import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { updateFeedSourceSchema } from '@/lib/api/schemas';
import {
  FEED_SOURCE_SELECT_COLUMNS,
  mapFeedSourceRow,
  type FeedSourceRow,
} from '@/lib/discover/presets';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid sourceId.');

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ sourceId: string }> }
) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { sourceId } = await context.params;
    const id = uuidSchema.parse(sourceId);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = updateFeedSourceSchema.parse(rawBody);
    const updateFields: Record<string, unknown> = {};
    if (input.enabled !== undefined) updateFields.enabled = input.enabled;
    if (input.name !== undefined) updateFields.name = input.name;
    if (input.language !== undefined) updateFields.language = input.language;

    if (Object.keys(updateFields).length === 0) {
      throw new AppError('VALIDATION_ERROR', 'No updatable fields provided.', 400);
    }

    const { data, error } = await supabase
      .from('discover_feed_sources')
      .update(updateFields)
      .eq('id', id)
      .eq('user_id', user.id)
      .select(FEED_SOURCE_SELECT_COLUMNS)
      .maybeSingle<FeedSourceRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }
    if (!data) {
      throw new AppError('NOT_FOUND', 'Feed source not found.', 404);
    }

    return NextResponse.json(mapFeedSourceRow(data));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ sourceId: string }> }
) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { sourceId } = await context.params;
    const id = uuidSchema.parse(sourceId);

    const { data: existing, error: fetchError } = await supabase
      .from('discover_feed_sources')
      .select('id, is_builtin')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle<{ id: string; is_builtin: boolean }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Feed source not found.', 404);
    }
    if (existing.is_builtin) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Built-in feed sources cannot be deleted. Disable them instead.',
        400
      );
    }

    const { error: deleteError } = await supabase
      .from('discover_feed_sources')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (deleteError) {
      throw new AppError('INTERNAL_ERROR', deleteError.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
