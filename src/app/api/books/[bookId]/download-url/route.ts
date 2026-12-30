import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid bookId format.');
const SIGNED_URL_TTL_SECONDS = 600;

interface RouteContext {
  params: Promise<{ bookId: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    const { data: book, error: fetchError } = await supabase
      .from('books')
      .select('id, storage_path')
      .eq('id', bookId)
      .maybeSingle<{ id: string; storage_path: string }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }

    if (!book) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    const { data: signed, error: signError } = await supabase.storage
      .from('books')
      .createSignedUrl(book.storage_path, SIGNED_URL_TTL_SECONDS);

    if (signError || !signed?.signedUrl) {
      throw new AppError(
        'INTERNAL_ERROR',
        signError?.message ?? 'Failed to issue signed download URL.',
        500
      );
    }

    return NextResponse.json(
      {
        downloadUrl: signed.signedUrl,
        expiresInSeconds: SIGNED_URL_TTL_SECONDS,
      },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
