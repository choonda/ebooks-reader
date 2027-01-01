import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { createDiscoverBookmarkSchema } from '@/lib/api/schemas';
import {
  DISCOVER_BOOKMARK_SELECT,
  mapDiscoverBookmarkRow,
  type DiscoverBookmarkRow,
} from '@/lib/discover/mappers';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { data, error } = await supabase
      .from('discover_bookmarks')
      .select(DISCOVER_BOOKMARK_SELECT)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .returns<DiscoverBookmarkRow[]>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({
      bookmarks: (data ?? []).map(mapDiscoverBookmarkRow),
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

    const input = createDiscoverBookmarkSchema.parse(rawBody);

    const { data, error } = await supabase
      .from('discover_bookmarks')
      .upsert(
        {
          user_id: user.id,
          url: input.url,
          title: input.title,
          summary: input.summary ?? null,
          source_name: input.sourceName,
          language: input.language,
          discussion_url: input.discussionUrl ?? null,
          published_at: input.publishedAt ?? null,
        },
        { onConflict: 'user_id,url' }
      )
      .select(DISCOVER_BOOKMARK_SELECT)
      .single<DiscoverBookmarkRow>();

    if (error || !data) {
      throw new AppError(
        'INTERNAL_ERROR',
        error?.message ?? 'Failed to save news bookmark.',
        500
      );
    }

    return NextResponse.json(mapDiscoverBookmarkRow(data), { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
