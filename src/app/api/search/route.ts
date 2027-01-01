import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { Locator, SearchResult } from '@/types/domain';

const uuidSchema = z.string().uuid('Invalid bookId format.');

interface FtsRpcRow {
  id: string;
  source_type: 'chunk' | 'highlight';
  book_id: string;
  book_title: string;
  chapter_title: string;
  snippet: string;
  locator: Locator;
  rank: number;
}

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { searchParams } = request.nextUrl;

    const q = searchParams.get('q')?.trim() ?? '';
    if (!q) {
      throw new AppError('VALIDATION_ERROR', 'Query parameter "q" is required.', 400, {
        field: 'q',
      });
    }

    const bookIdParam = searchParams.get('bookId');
    const bookId = bookIdParam ? uuidSchema.parse(bookIdParam) : null;

    const rawLimit = searchParams.get('limit');
    const parsedLimit = rawLimit ? Number(rawLimit) : 30;
    const limit =
      Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 50
        ? parsedLimit
        : 30;

    const { data, error } = await supabase.rpc('search_library_fts', {
      p_query: q,
      p_limit: limit,
      p_book_id: bookId,
    });

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    const results: SearchResult[] = ((data ?? []) as FtsRpcRow[]).map((row) => ({
      id: row.id,
      sourceType: row.source_type,
      bookId: row.book_id,
      bookTitle: row.book_title,
      chapterTitle: row.chapter_title ?? '',
      snippet: row.snippet,
      locator: row.locator,
    }));

    return NextResponse.json({ results }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
