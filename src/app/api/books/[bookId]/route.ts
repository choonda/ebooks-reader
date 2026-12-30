import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { updateBookSchema } from '@/lib/api/schemas';
import {
  BOOK_SELECT_COLUMNS,
  resolveCoverUrls,
  type BookRow,
} from '@/lib/books/mapper';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

const uuidSchema = z.string().uuid('Invalid bookId format.');

interface RouteContext {
  params: Promise<{ bookId: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    const { data, error } = await supabase
      .from('books')
      .select(BOOK_SELECT_COLUMNS)
      .eq('id', bookId)
      .maybeSingle<BookRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    if (!data) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    const { count: highlightCount } = await supabase
      .from('highlights')
      .select('id', { count: 'exact', head: true })
      .eq('book_id', bookId);

    const [book] = await resolveCoverUrls(supabase, [data]);
    return NextResponse.json(
      { ...book, highlightCount: highlightCount ?? 0 },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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

    const input = updateBookSchema.parse(rawBody);

    if (
      input.coverPath &&
      !/^https?:\/\//i.test(input.coverPath) &&
      !input.coverPath.startsWith(`${user.id}/`)
    ) {
      throw new AppError(
        'FORBIDDEN',
        'coverPath must belong to the authenticated user or be an http(s) URL.',
        403
      );
    }

    const updatePayload: Record<string, unknown> = {};
    if (input.title !== undefined) updatePayload.title = input.title;
    if (input.author !== undefined) updatePayload.author = input.author;
    if (input.description !== undefined) updatePayload.description = input.description;
    if (input.coverPath !== undefined) updatePayload.cover_path = input.coverPath;
    if (input.status !== undefined) updatePayload.status = input.status;
    if (input.progressPct !== undefined) {
      updatePayload.progress_pct = input.progressPct;
      updatePayload.last_read_at = new Date().toISOString();
    }
    if (input.lastLocator !== undefined) {
      updatePayload.last_locator = input.lastLocator;
      updatePayload.last_read_at = new Date().toISOString();
    }
    if (input.metadata !== undefined) updatePayload.metadata = input.metadata;

    if (Object.keys(updatePayload).length === 0) {
      throw new AppError('VALIDATION_ERROR', 'At least one field must be provided.', 400);
    }

    const { data, error } = await supabase
      .from('books')
      .update(updatePayload)
      .eq('id', bookId)
      .select(BOOK_SELECT_COLUMNS)
      .maybeSingle<BookRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    if (!data) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    const [book] = await resolveCoverUrls(supabase, [data]);
    return NextResponse.json(book, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { bookId } = await context.params;
    uuidSchema.parse(bookId);

    const { data: existing, error: fetchError } = await supabase
      .from('books')
      .select('id, storage_path, cover_path')
      .eq('id', bookId)
      .maybeSingle<{ id: string; storage_path: string; cover_path: string | null }>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Book not found.', 404);
    }

    // Remove raw file + storage-hosted cover from private books bucket
    const pathsToRemove = [existing.storage_path];
    if (existing.cover_path && !/^https?:\/\//i.test(existing.cover_path)) {
      pathsToRemove.push(existing.cover_path);
    }

    await supabase.storage.from('books').remove(pathsToRemove);

    const { error: deleteError } = await supabase
      .from('books')
      .delete()
      .eq('id', bookId);

    if (deleteError) {
      throw new AppError('INTERNAL_ERROR', deleteError.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
