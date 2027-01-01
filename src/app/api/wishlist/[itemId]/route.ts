import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { updateWishlistItemSchema } from '@/lib/api/schemas';
import {
  mapWishlistItemRow,
  WISHLIST_ITEM_SELECT,
  type WishlistItemRow,
} from '@/lib/discover/mappers';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid wishlist item id.');

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { itemId } = await context.params;
    const id = uuidSchema.parse(itemId);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = updateWishlistItemSchema.parse(rawBody);
    const updateFields: Record<string, unknown> = {};
    if (input.status !== undefined) updateFields.status = input.status;
    if (input.reason !== undefined) updateFields.reason = input.reason;
    if (input.tags !== undefined) updateFields.tags = input.tags;

    if (Object.keys(updateFields).length === 0) {
      throw new AppError('VALIDATION_ERROR', 'No updatable fields provided.', 400);
    }

    const { data, error } = await supabase
      .from('wishlist_items')
      .update(updateFields)
      .eq('id', id)
      .eq('user_id', user.id)
      .select(WISHLIST_ITEM_SELECT)
      .maybeSingle<WishlistItemRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }
    if (!data) {
      throw new AppError('NOT_FOUND', 'Wishlist item not found.', 404);
    }

    return NextResponse.json(mapWishlistItemRow(data));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ itemId: string }> }
) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { itemId } = await context.params;
    const id = uuidSchema.parse(itemId);

    const { data, error } = await supabase
      .from('wishlist_items')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle<{ id: string }>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }
    if (!data) {
      throw new AppError('NOT_FOUND', 'Wishlist item not found.', 404);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
