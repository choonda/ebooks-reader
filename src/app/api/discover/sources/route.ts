import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { createFeedSourceSchema } from '@/lib/api/schemas';
import {
  ensureAndListUserSources,
  FEED_SOURCE_SELECT_COLUMNS,
  mapFeedSourceRow,
  type FeedSourceRow,
} from '@/lib/discover/presets';
import { fetchRssSource } from '@/lib/discover/rss';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const sources = await ensureAndListUserSources(supabase, user.id);
    return NextResponse.json({ sources });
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

    const input = createFeedSourceSchema.parse(rawBody);

    // SSRF-guarded live probe to validate the URL returns valid RSS/Atom XML
    const probed = await fetchRssSource({
      id: 'probe',
      name: input.name || 'Custom RSS',
      url: input.url,
      language: input.language,
      category: input.category,
    });

    const resolvedName = (input.name?.trim() || probed.feedTitle || 'Custom RSS').slice(
      0,
      120
    );

    const { data, error } = await supabase
      .from('discover_feed_sources')
      .insert({
        user_id: user.id,
        preset_key: null,
        name: resolvedName,
        source_type: 'rss',
        url: input.url,
        language: input.language,
        category: input.category,
        enabled: true,
        is_builtin: false,
      })
      .select(FEED_SOURCE_SELECT_COLUMNS)
      .single<FeedSourceRow>();

    if (error) {
      if (error.code === '23505') {
        throw new AppError(
          'CONFLICT',
          'This RSS feed URL is already in your subscriptions.',
          409
        );
      }
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json(mapFeedSourceRow(data), { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
