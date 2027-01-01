import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid tagId format.');

interface RouteContext {
  params: Promise<{ tagId: string }>;
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { tagId } = await context.params;
    uuidSchema.parse(tagId);

    const { error } = await supabase.from('tags').delete().eq('id', tagId);
    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
