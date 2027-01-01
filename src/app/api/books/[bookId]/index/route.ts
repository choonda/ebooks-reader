import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { embedTexts, formatVectorLiteral } from '@/lib/ai/embeddings';
import { AppError, handleApiError } from '@/lib/api/errors';
import { indexBookBatchSchema } from '@/lib/api/schemas';
import { parseLocator } from '@/lib/reader/locator';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid bookId format.');

interface RouteContext {
  params: Promise<{ bookId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = indexBookBatchSchema.parse(rawBody);

    const { data: book, error: bookError } = await supabase
      .from('books')
      .select('id')
      .eq('id', bookId)
      .maybeSingle<{ id: string }>();

    if (bookError) {
      throw new AppError('INTERNAL_ERROR', bookError.message, 500);
    }
    if (!book) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    const normalizedChunks = input.chunks.map((chunk) => {
      const locator = parseLocator(chunk.locator);
      if (!locator) {
        throw new AppError(
          'VALIDATION_ERROR',
          `Chunk ${chunk.chunkIndex} has an invalid locator.`,
          400
        );
      }
      return { ...chunk, locator };
    });

    // Generate 768-dim Gemini embeddings for this <= 20-chunk batch
    const embeddings = await embedTexts(
      normalizedChunks.map((c) =>
        c.chapterTitle ? `${c.chapterTitle}\n${c.content}` : c.content
      )
    );

    if (embeddings.length !== normalizedChunks.length) {
      throw new AppError(
        'UPSTREAM_ERROR',
        'Embedding count did not match chunk batch size.',
        502
      );
    }

    const rowsToUpsert = normalizedChunks.map((chunk, idx) => ({
      user_id: user.id,
      book_id: bookId,
      chunk_index: chunk.chunkIndex,
      chapter_title: chunk.chapterTitle,
      content: chunk.content,
      progress_pct: chunk.progressPct,
      locator: chunk.locator,
      embedding: formatVectorLiteral(embeddings[idx]),
    }));

    const { error: upsertError } = await supabase
      .from('book_chunks')
      .upsert(rowsToUpsert, { onConflict: 'book_id,chunk_index' });

    if (upsertError) {
      await supabase
        .from('books')
        .update({ index_status: 'failed' })
        .eq('id', bookId);
      throw new AppError('INTERNAL_ERROR', upsertError.message, 500);
    }

    const { count: indexedCountRaw, error: countError } = await supabase
      .from('book_chunks')
      .select('id', { count: 'exact', head: true })
      .eq('book_id', bookId);

    if (countError) {
      throw new AppError('INTERNAL_ERROR', countError.message, 500);
    }

    const indexedChunks = indexedCountRaw ?? normalizedChunks.length;
    const computedPct = Math.round((indexedChunks / input.totalChunks) * 100);
    const indexStatus: 'indexing' | 'ready' = input.isFinalBatch ? 'ready' : 'indexing';
    const indexProgress = input.isFinalBatch
      ? 100
      : Math.min(99, Math.max(1, computedPct));

    const { error: updateError } = await supabase
      .from('books')
      .update({
        index_status: indexStatus,
        index_progress: indexProgress,
        total_chunks: input.totalChunks,
      })
      .eq('id', bookId);

    if (updateError) {
      throw new AppError('INTERNAL_ERROR', updateError.message, 500);
    }

    return NextResponse.json(
      {
        indexStatus,
        indexProgress,
        indexedChunks,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    const { data: book, error: fetchError } = await supabase
      .from('books')
      .select('id')
      .eq('id', bookId)
      .maybeSingle<{ id: string }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }
    if (!book) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    const { error: deleteChunksError } = await supabase
      .from('book_chunks')
      .delete()
      .eq('book_id', bookId);

    if (deleteChunksError) {
      throw new AppError('INTERNAL_ERROR', deleteChunksError.message, 500);
    }

    const { error: resetError } = await supabase
      .from('books')
      .update({
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
      })
      .eq('id', bookId);

    if (resetError) {
      throw new AppError('INTERNAL_ERROR', resetError.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
