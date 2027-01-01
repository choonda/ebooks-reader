import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { createWishlistItemSchema } from '@/lib/api/schemas';
import {
  mapWishlistItemRow,
  WISHLIST_ITEM_SELECT,
  type WishlistItemRow,
} from '@/lib/discover/mappers';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') ?? 'all';

    let query = supabase
      .from('wishlist_items')
      .select(WISHLIST_ITEM_SELECT)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (status === 'want' || status === 'acquired') {
      query = query.eq('status', status);
    }

    const { data, error } = await query.returns<WishlistItemRow[]>();
    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({
      items: (data ?? []).map(mapWishlistItemRow),
    });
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

    const input = createWishlistItemSchema.parse(rawBody);

    const { data, error } = await supabase
      .from('wishlist_items')
      .insert({
        user_id: user.id,
        title: input.title,
        author: input.author || 'Unknown',
        description: input.description ?? null,
        cover_url: input.coverUrl ?? null,
        isbn: input.isbn ?? null,
        reason: input.reason ?? '',
        tags: input.tags ?? [],
        status: 'want',
        source: input.source,
      })
      .select(WISHLIST_ITEM_SELECT)
      .single<WishlistItemRow>();

    if (error || !data) {
      throw new AppError(
        'INTERNAL_ERROR',
        error?.message ?? 'Failed to add item to wishlist.',
        500
      );
    }

    return NextResponse.json(mapWishlistItemRow(data), { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
