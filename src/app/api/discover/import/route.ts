import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { discoverImportSchema } from '@/lib/api/schemas';
import {
  BOOK_SELECT_COLUMNS,
  resolveCoverUrls,
  type BookRow,
} from '@/lib/books/mapper';
import { coverExtensionFromMime } from '@/lib/books/upload-validation';
import {
  MAX_REMOTE_BOOK_BYTES,
  readResponseWithSizeLimit,
  safeFetch,
} from '@/lib/security/ssrf';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = discoverImportSchema.parse(rawBody);

    // 1. SSRF-guarded streaming download of remote ebook file
    const { response: bookRes } = await safeFetch(input.downloadUrl);
    if (bookRes.status === 429) {
      throw new AppError(
        'UPSTREAM_RATE_LIMIT',
        'Remote book catalog rate limited the download.',
        429
      );
    }
    if (!bookRes.ok) {
      throw new AppError(
        'UPSTREAM_ERROR',
        `Remote ebook download failed with HTTP ${bookRes.status}.`,
        502
      );
    }

    const bookBuffer = await readResponseWithSizeLimit(bookRes, MAX_REMOTE_BOOK_BYTES);
    if (bookBuffer.byteLength === 0) {
      throw new AppError('UPSTREAM_ERROR', 'Downloaded ebook file is empty.', 502);
    }

    const bookId = crypto.randomUUID();
    const storagePath = `${user.id}/${bookId}/original.${input.format}`;
    const contentType =
      input.format === 'epub' ? 'application/epub+zip' : 'application/pdf';

    const { error: uploadError } = await supabase.storage
      .from('books')
      .upload(storagePath, bookBuffer, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      throw new AppError('INTERNAL_ERROR', uploadError.message, 500);
    }

    // 2. Best-effort SSRF-guarded cover download into private Storage
    let coverPath: string | null = input.coverUrl ?? null;
    const uploadedPaths: string[] = [storagePath];

    if (input.coverUrl) {
      try {
        const { response: coverRes } = await safeFetch(input.coverUrl, {
          timeoutMs: 8_000,
        });
        if (coverRes.ok) {
          const mime = (coverRes.headers.get('content-type') ?? 'image/jpeg')
            .split(';')[0]
            .trim()
            .toLowerCase();

          if (mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp') {
            const coverBuffer = await readResponseWithSizeLimit(coverRes, MAX_COVER_BYTES);
            if (coverBuffer.byteLength > 0) {
              const ext = coverExtensionFromMime(mime);
              const candidatePath = `${user.id}/${bookId}/cover.${ext}`;
              const { error: coverUploadError } = await supabase.storage
                .from('books')
                .upload(candidatePath, coverBuffer, {
                  contentType: mime,
                  upsert: false,
                });

              if (!coverUploadError) {
                coverPath = candidatePath;
                uploadedPaths.push(candidatePath);
              }
            }
          }
        }
      } catch {
        // Keep external coverUrl fallback without aborting the book import.
      }
    }

    // 3. Persist book row with index_status='none' (zero automatic AI embeddings)
    const { data, error: insertError } = await supabase
      .from('books')
      .insert({
        id: bookId,
        user_id: user.id,
        title: input.title,
        author: input.author || 'Unknown',
        description: input.description ?? null,
        cover_path: coverPath,
        format: input.format,
        source_type: input.sourceType,
        source_external_id: input.sourceExternalId ?? null,
        storage_path: storagePath,
        file_size_bytes: bookBuffer.byteLength,
        status: 'want',
        progress_pct: 0,
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
        metadata: {},
      })
      .select(BOOK_SELECT_COLUMNS)
      .single<BookRow>();

    if (insertError || !data) {
      await supabase.storage.from('books').remove(uploadedPaths);
      throw new AppError(
        'INTERNAL_ERROR',
        insertError?.message ?? 'Failed to save imported book record.',
        500
      );
    }

    const [book] = await resolveCoverUrls(supabase, [data]);
    return NextResponse.json(book, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
