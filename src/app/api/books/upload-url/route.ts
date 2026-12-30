import crypto from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import {
  coverExtensionFromMime,
  validateUploadRequest,
} from '@/lib/books/upload-validation';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    if (!rawBody || typeof rawBody !== 'object') {
      throw new AppError('VALIDATION_ERROR', 'Invalid upload request body.', 400);
    }

    const validated = validateUploadRequest(rawBody as Record<string, unknown>);
    const bookId = crypto.randomUUID();
    const storagePath = `${user.id}/${bookId}/original.${validated.format}`;

    const { data: bookSigned, error: bookSignError } = await supabase.storage
      .from('books')
      .createSignedUploadUrl(storagePath);

    if (bookSignError || !bookSigned?.signedUrl) {
      throw new AppError(
        'INTERNAL_ERROR',
        bookSignError?.message ?? 'Failed to create signed upload URL.',
        500
      );
    }

    let coverPath: string | null = null;
    let coverUploadUrl: string | null = null;
    let coverUploadToken: string | null = null;

    if (validated.hasCover && validated.coverContentType) {
      const ext = coverExtensionFromMime(validated.coverContentType);
      coverPath = `${user.id}/${bookId}/cover.${ext}`;

      const { data: coverSigned, error: coverSignError } = await supabase.storage
        .from('books')
        .createSignedUploadUrl(coverPath);

      if (coverSignError || !coverSigned?.signedUrl) {
        throw new AppError(
          'INTERNAL_ERROR',
          coverSignError?.message ?? 'Failed to create signed cover upload URL.',
          500
        );
      }

      coverUploadUrl = coverSigned.signedUrl;
      coverUploadToken = coverSigned.token ?? null;
    }

    return NextResponse.json(
      {
        bookId,
        storagePath,
        uploadUrl: bookSigned.signedUrl,
        uploadToken: bookSigned.token ?? null,
        coverPath,
        coverUploadUrl,
        coverUploadToken,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
