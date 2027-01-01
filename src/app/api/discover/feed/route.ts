import { NextResponse, type NextRequest } from 'next/server';
import { handleApiError } from '@/lib/api/errors';
import { aggregateFeedSources } from '@/lib/discover/aggregator';
import { ensureAndListUserSources } from '@/lib/discover/presets';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { FeedLanguage } from '@/types/domain';

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { searchParams } = new URL(request.url);

    const rawLang = searchParams.get('lang') ?? 'all';
    const lang: 'all' | FeedLanguage =
      rawLang === 'zh' || rawLang === 'en' ? rawLang : 'all';
    const sourceId = searchParams.get('sourceId')?.trim() || undefined;
    const q = searchParams.get('q')?.trim() || undefined;
    const refresh =
      searchParams.get('refresh') === '1' || searchParams.get('refresh') === 'true';

    const sources = await ensureAndListUserSources(supabase, user.id);

    const [aggregated, bookmarksResult] = await Promise.all([
      aggregateFeedSources(sources, { lang, sourceId, q, refresh }),
      supabase
        .from('discover_bookmarks')
        .select('id, url')
        .eq('user_id', user.id)
        .returns<Array<{ id: string; url: string }>>(),
    ]);

    const bookmarkByUrl = new Map<string, string>();
    for (const row of bookmarksResult.data ?? []) {
      bookmarkByUrl.set(row.url, row.id);
    }

    const items = aggregated.items.map((item) => {
      const bookmarkId = bookmarkByUrl.get(item.url) ?? null;
      return {
        ...item,
        bookmarked: Boolean(bookmarkId),
        bookmarkId,
      };
    });

    return NextResponse.json({
      items,
      sources,
      failedSources: aggregated.failedSources,
      fetchedAt: aggregated.fetchedAt,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
