import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid bookmarkId.');

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ bookmarkId: string }> }
) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { bookmarkId } = await context.params;
    const id = uuidSchema.parse(bookmarkId);

    const { data, error } = await supabase
      .from('discover_bookmarks')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle<{ id: string }>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }
    if (!data) {
      throw new AppError('NOT_FOUND', 'Bookmark not found.', 404);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
