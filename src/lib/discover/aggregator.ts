import { fetchHackerNewsSource } from '@/lib/discover/hackernews';
import { fetchRssSource } from '@/lib/discover/rss';
import type { DiscoverFeedItem, DiscoverFeedSource, FeedLanguage } from '@/types/domain';

export const FEED_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface CachedSourceEntry {
  items: DiscoverFeedItem[];
  fetchedAt: number;
}

const sourceCache = new Map<string, CachedSourceEntry>();

export function clearFeedCache(): void {
  sourceCache.clear();
}

export interface FailedFeedSource {
  sourceId: string;
  name: string;
  error: string;
}

export interface AggregatedFeedResult {
  items: DiscoverFeedItem[];
  failedSources: FailedFeedSource[];
  fetchedAt: string;
}

export interface AggregateFeedOptions {
  lang?: 'all' | FeedLanguage;
  sourceId?: string;
  q?: string;
  refresh?: boolean;
  nowMs?: number;
  fetchSourceFn?: (source: DiscoverFeedSource) => Promise<DiscoverFeedItem[]>;
}

async function defaultFetchSource(source: DiscoverFeedSource): Promise<DiscoverFeedItem[]> {
  if (source.sourceType === 'hn') {
    return fetchHackerNewsSource(source);
  }
  const parsed = await fetchRssSource(source);
  return parsed.items;
}

function normalizeUrlForDedupe(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.origin.toLowerCase()}${pathname}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export async function aggregateFeedSources(
  sources: DiscoverFeedSource[],
  options: AggregateFeedOptions = {}
): Promise<AggregatedFeedResult> {
  const nowMs = options.nowMs ?? Date.now();
  const fetchSourceFn = options.fetchSourceFn ?? defaultFetchSource;

  const targetSources = sources.filter((s) => {
    if (!s.enabled) return false;
    if (options.sourceId && s.id !== options.sourceId) return false;
    if (options.lang && options.lang !== 'all' && s.language !== options.lang) return false;
    return true;
  });

  const failedSources: FailedFeedSource[] = [];
  const allItems: DiscoverFeedItem[] = [];

  const settled = await Promise.allSettled(
    targetSources.map(async (source) => {
      const cacheKey = `${source.sourceType}:${source.url}`;
      const cached = sourceCache.get(cacheKey);
      if (!options.refresh && cached && nowMs - cached.fetchedAt < FEED_CACHE_TTL_MS) {
        return cached.items.map((item) => ({
          ...item,
          sourceId: source.id,
          sourceName: source.name,
          language: source.language,
          category: source.category,
        }));
      }

      const freshItems = await fetchSourceFn(source);
      sourceCache.set(cacheKey, { items: freshItems, fetchedAt: nowMs });
      return freshItems;
    })
  );

  settled.forEach((result, index) => {
    const source = targetSources[index];
    if (result.status === 'fulfilled') {
      allItems.push(...result.value);
    } else {
      failedSources.push({
        sourceId: source.id,
        name: source.name,
        error:
          result.reason instanceof Error
            ? result.reason.message
            : 'Failed to load feed source.',
      });
    }
  });

  // Deduplicate by normalized URL
  const seen = new Set<string>();
  const deduped: DiscoverFeedItem[] = [];
  for (const item of allItems) {
    const key = normalizeUrlForDedupe(item.url);
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  // Optional keyword filter
  const keyword = options.q?.trim().toLowerCase() ?? '';
  const filtered = keyword
    ? deduped.filter(
        (item) =>
          item.title.toLowerCase().includes(keyword) ||
          (item.summary?.toLowerCase().includes(keyword) ?? false) ||
          item.sourceName.toLowerCase().includes(keyword)
      )
    : deduped;

  // Sort newest first; items without publishedAt sink to the bottom
  filtered.sort((a, b) => {
    const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
    const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
    if (bTime !== aTime) return bTime - aTime;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  return {
    items: filtered.slice(0, 80),
    failedSources,
    fetchedAt: new Date(nowMs).toISOString(),
  };
}
