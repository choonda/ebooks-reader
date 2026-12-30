import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import {
  bookFormatSchema,
  bookStatusSchema,
  createBookSchema,
  indexStatusSchema,
} from '@/lib/api/schemas';
import {
  BOOK_SELECT_COLUMNS,
  resolveCoverUrls,
  type BookRow,
} from '@/lib/books/mapper';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const ALLOWED_SORTS = new Set(['last_read_at', 'created_at', 'title']);

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { searchParams } = request.nextUrl;

    const statusParam = searchParams.get('status');
    const formatParam = searchParams.get('format');
    const indexStatusParam = searchParams.get('indexStatus');
    const sortParam = searchParams.get('sort') ?? 'last_read_at';
    const q = searchParams.get('q')?.trim();

    let query = supabase.from('books').select(BOOK_SELECT_COLUMNS);

    if (statusParam) {
      const status = bookStatusSchema.parse(statusParam);
      query = query.eq('status', status);
    }

    if (formatParam) {
      const format = bookFormatSchema.parse(formatParam);
      query = query.eq('format', format);
    }

    if (indexStatusParam) {
      const indexStatus = indexStatusSchema.parse(indexStatusParam);
      query = query.eq('index_status', indexStatus);
    }

    if (q) {
      const escaped = q.replace(/[%_,()]/g, ' ').trim();
      if (escaped) {
        query = query.or(`title.ilike.%${escaped}%,author.ilike.%${escaped}%`);
      }
    }

    const sortColumn = ALLOWED_SORTS.has(sortParam) ? sortParam : 'last_read_at';
    if (sortColumn === 'title') {
      query = query.order('title', { ascending: true });
    } else if (sortColumn === 'created_at') {
      query = query.order('created_at', { ascending: false });
    } else {
      query = query
        .order('last_read_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    const books = await resolveCoverUrls(supabase, (data ?? []) as BookRow[]);
    return NextResponse.json({ books }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = createBookSchema.parse(rawBody);

    const expectedPrefix = `${user.id}/`;
    if (!input.storagePath.startsWith(expectedPrefix)) {
      throw new AppError(
        'FORBIDDEN',
        'storagePath must belong to the authenticated user.',
        403
      );
    }

    if (
      input.coverPath &&
      !/^https?:\/\//i.test(input.coverPath) &&
      !input.coverPath.startsWith(expectedPrefix)
    ) {
      throw new AppError(
        'FORBIDDEN',
        'coverPath must belong to the authenticated user or be an http(s) URL.',
        403
      );
    }

    // Uploads strictly start unindexed (zero automatic AI embedding calls).
    const { data, error } = await supabase
      .from('books')
      .insert({
        id: input.id,
        user_id: user.id,
        title: input.title,
        author: input.author || 'Unknown',
        description: input.description ?? null,
        cover_path: input.coverPath ?? null,
        format: input.format,
        source_type: input.sourceType,
        source_external_id: input.sourceExternalId ?? null,
        storage_path: input.storagePath,
        file_size_bytes: input.fileSizeBytes,
        status: 'want',
        progress_pct: 0,
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
        metadata: input.metadata ?? {},
      })
      .select(BOOK_SELECT_COLUMNS)
      .single<BookRow>();

    if (error || !data) {
      throw new AppError(
        'INTERNAL_ERROR',
        error?.message ?? 'Failed to persist book record.',
        500
      );
    }

    const [book] = await resolveCoverUrls(supabase, [data]);
    return NextResponse.json(book, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
