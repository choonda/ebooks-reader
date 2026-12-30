import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { enrichBookSchema } from '@/lib/api/schemas';
import { searchMetadataCandidates } from '@/lib/book-sources/metadata';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid bookId format.');

interface RouteContext {
  params: Promise<{ bookId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    const { data: book, error: fetchError } = await supabase
      .from('books')
      .select('id, title, author')
      .eq('id', bookId)
      .maybeSingle<{ id: string; title: string; author: string }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }

    if (!book) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    let rawBody: unknown = {};
    try {
      const text = await request.text();
      rawBody = text ? JSON.parse(text) : {};
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = enrichBookSchema.parse(rawBody);
    const defaultQuery =
      book.author && book.author !== 'Unknown'
        ? `${book.title} ${book.author}`
        : book.title;

    const candidates = await searchMetadataCandidates({
      query: input.query?.trim() || defaultQuery,
      isbn: input.isbn?.trim() || undefined,
    });

    return NextResponse.json({ candidates }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
