import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { tryGenerateHighlightEmbedding } from '@/lib/ai/embeddings';
import { AppError, handleApiError } from '@/lib/api/errors';
import { updateHighlightSchema } from '@/lib/api/schemas';
import {
  HIGHLIGHT_SELECT_COLUMNS,
  mapHighlightRow,
  type HighlightRow,
} from '@/lib/notes/mapper';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid highlightId format.');

interface RouteContext {
  params: Promise<{ highlightId: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { highlightId } = await context.params;
    uuidSchema.parse(highlightId);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = updateHighlightSchema.parse(rawBody);
    if (
      input.color === undefined &&
      input.noteText === undefined &&
      input.tagIds === undefined
    ) {
      throw new AppError(
        'VALIDATION_ERROR',
        'At least one field (color, noteText, or tagIds) must be provided.',
        400
      );
    }

    const { data: existing, error: existsError } = await supabase
      .from('highlights')
      .select('id, quote_text')
      .eq('id', highlightId)
      .maybeSingle<{ id: string; quote_text: string }>();

    if (existsError) {
      throw new AppError('INTERNAL_ERROR', existsError.message, 500);
    }
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Highlight not found.', 404);
    }

    const updatePayload: Record<string, unknown> = {};
    if (input.color !== undefined) updatePayload.color = input.color;
    if (input.noteText !== undefined) {
      updatePayload.note_text = input.noteText;
      const reEmbedded = await tryGenerateHighlightEmbedding(
        existing.quote_text,
        input.noteText
      );
      if (reEmbedded) {
        updatePayload.embedding = reEmbedded;
      }
    }

    if (Object.keys(updatePayload).length > 0) {
      const { error: updateError } = await supabase
        .from('highlights')
        .update(updatePayload)
        .eq('id', highlightId);

      if (updateError) {
        throw new AppError('INTERNAL_ERROR', updateError.message, 500);
      }
    }

    if (input.tagIds !== undefined) {
      const { error: clearError } = await supabase
        .from('highlight_tags')
        .delete()
        .eq('highlight_id', highlightId);

      if (clearError) {
        throw new AppError('INTERNAL_ERROR', clearError.message, 500);
      }

      const uniqueTagIds = Array.from(new Set(input.tagIds));
      if (uniqueTagIds.length > 0) {
        const { error: linkError } = await supabase.from('highlight_tags').insert(
          uniqueTagIds.map((tagId) => ({
            highlight_id: highlightId,
            tag_id: tagId,
            user_id: user.id,
          }))
        );

        if (linkError) {
          throw new AppError('INTERNAL_ERROR', linkError.message, 500);
        }
      }
    }

    const { data: updated, error: fetchError } = await supabase
      .from('highlights')
      .select(HIGHLIGHT_SELECT_COLUMNS)
      .eq('id', highlightId)
      .single<HighlightRow>();

    if (fetchError || !updated) {
      throw new AppError(
        'INTERNAL_ERROR',
        fetchError?.message ?? 'Failed to reload highlight.',
        500
      );
    }

    return NextResponse.json(mapHighlightRow(updated), { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { highlightId } = await context.params;
    uuidSchema.parse(highlightId);

    const { data: existing, error: fetchError } = await supabase
      .from('highlights')
      .select('id')
      .eq('id', highlightId)
      .maybeSingle<{ id: string }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Highlight not found.', 404);
    }

    const { error: deleteError } = await supabase
      .from('highlights')
      .delete()
      .eq('id', highlightId);

    if (deleteError) {
      throw new AppError('INTERNAL_ERROR', deleteError.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
