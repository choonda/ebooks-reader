import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { tryGenerateHighlightEmbedding } from '@/lib/ai/embeddings';
import { AppError, handleApiError } from '@/lib/api/errors';
import { createHighlightSchema, highlightColorSchema } from '@/lib/api/schemas';
import {
  HIGHLIGHT_SELECT_COLUMNS,
  mapHighlightRow,
  type HighlightRow,
} from '@/lib/notes/mapper';
import { parseLocator } from '@/lib/reader/locator';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid();

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { searchParams } = request.nextUrl;

    const bookIdParam = searchParams.get('bookId');
    const tagIdParam = searchParams.get('tagId');
    const colorParam = searchParams.get('color');

    let query = supabase
      .from('highlights')
      .select(HIGHLIGHT_SELECT_COLUMNS)
      .order('created_at', { ascending: false });

    if (bookIdParam) {
      const bookId = uuidSchema.parse(bookIdParam);
      query = query.eq('book_id', bookId);
    }

    if (colorParam) {
      const color = highlightColorSchema.parse(colorParam);
      query = query.eq('color', color);
    }

    if (tagIdParam) {
      const tagId = uuidSchema.parse(tagIdParam);
      const { data: links, error: linkError } = await supabase
        .from('highlight_tags')
        .select('highlight_id')
        .eq('tag_id', tagId);

      if (linkError) {
        throw new AppError('INTERNAL_ERROR', linkError.message, 500);
      }

      const ids = (links ?? []).map((l: { highlight_id: string }) => l.highlight_id);
      if (ids.length === 0) {
        return NextResponse.json({ highlights: [] }, { status: 200 });
      }
      query = query.in('id', ids);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    const highlights = ((data ?? []) as unknown as HighlightRow[]).map(mapHighlightRow);
    return NextResponse.json({ highlights }, { status: 200 });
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

    const input = createHighlightSchema.parse(rawBody);
    const normalizedLocator = parseLocator(input.locator);
    if (!normalizedLocator) {
      throw new AppError(
        'VALIDATION_ERROR',
        'locator must include valid cfi (for epub) or page >= 1 (for pdf).',
        400,
        { field: 'locator' }
      );
    }

    const embedding = await tryGenerateHighlightEmbedding(
      input.quoteText,
      input.noteText
    );

    const { data: inserted, error: insertError } = await supabase
      .from('highlights')
      .insert({
        user_id: user.id,
        book_id: input.bookId,
        color: input.color,
        quote_text: input.quoteText,
        note_text: input.noteText,
        chapter_title: input.chapterTitle,
        locator: normalizedLocator,
        progress_pct: input.progressPct,
        ...(embedding ? { embedding } : {}),
      })
      .select('id')
      .single<{ id: string }>();

    if (insertError || !inserted) {
      throw new AppError(
        'INTERNAL_ERROR',
        insertError?.message ?? 'Failed to create highlight.',
        500
      );
    }

    if (input.tagIds.length > 0) {
      const uniqueTagIds = Array.from(new Set(input.tagIds));
      const { error: tagLinkError } = await supabase.from('highlight_tags').insert(
        uniqueTagIds.map((tagId) => ({
          highlight_id: inserted.id,
          tag_id: tagId,
          user_id: user.id,
        }))
      );

      if (tagLinkError) {
        throw new AppError('INTERNAL_ERROR', tagLinkError.message, 500);
      }
    }

    const { data: fullRow, error: fetchError } = await supabase
      .from('highlights')
      .select(HIGHLIGHT_SELECT_COLUMNS)
      .eq('id', inserted.id)
      .single<HighlightRow>();

    if (fetchError || !fullRow) {
      throw new AppError(
        'INTERNAL_ERROR',
        fetchError?.message ?? 'Failed to load created highlight.',
        500
      );
    }

    return NextResponse.json(mapHighlightRow(fullRow), { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
