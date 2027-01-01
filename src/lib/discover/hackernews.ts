import { AppError } from '@/lib/api/errors';
import { stripHtmlToExcerpt } from '@/lib/discover/rss';
import type { DiscoverFeedItem, DiscoverFeedSource } from '@/types/domain';

const HN_API_BASE = 'https://hacker-news.firebaseio.com/v0';
const HN_ITEM_LIMIT = 18;
const HN_TIMEOUT_MS = 8_000;

export interface RawHnItem {
  id: number;
  title?: string;
  url?: string;
  text?: string;
  score?: number;
  time?: number;
  by?: string;
  descendants?: number;
  dead?: boolean;
  deleted?: boolean;
}

export function normalizeHnStory(
  story: RawHnItem,
  source: Pick<DiscoverFeedSource, 'id' | 'name' | 'language' | 'category'>
): DiscoverFeedItem | null {
  if (!story || story.dead || story.deleted || !story.title?.trim()) {
    return null;
  }

  const discussionUrl = `https://news.ycombinator.com/item?id=${story.id}`;
  const articleUrl =
    story.url && /^https?:\/\//i.test(story.url) ? story.url.trim() : discussionUrl;

  const metaParts: string[] = [];
  if (typeof story.score === 'number') metaParts.push(`${story.score} pts`);
  if (typeof story.descendants === 'number') metaParts.push(`${story.descendants} comments`);
  if (story.by) metaParts.push(`by ${story.by}`);

  const textExcerpt = story.text ? stripHtmlToExcerpt(story.text, 200) : null;
  const summary = textExcerpt
    ? `${metaParts.join(' · ')} — ${textExcerpt}`
    : metaParts.length > 0
      ? metaParts.join(' · ')
      : null;

  return {
    id: `hn-${story.id}`,
    title: story.title.trim(),
    url: articleUrl,
    summary,
    sourceId: source.id,
    sourceName: source.name,
    language: source.language,
    category: source.category,
    publishedAt:
      typeof story.time === 'number' ? new Date(story.time * 1000).toISOString() : null,
    discussionUrl,
    score: typeof story.score === 'number' ? story.score : null,
    bookmarked: false,
    bookmarkId: null,
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  fetchFn: typeof fetch
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HN_TIMEOUT_MS);
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AppError('UPSTREAM_ERROR', `Hacker News API returned HTTP ${res.status}.`, 502);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHackerNewsSource(
  source: Pick<DiscoverFeedSource, 'id' | 'name' | 'language' | 'category'>,
  fetchFn: typeof fetch = fetch,
  limit = HN_ITEM_LIMIT
): Promise<DiscoverFeedItem[]> {
  const topIds = await fetchJsonWithTimeout<number[]>(
    `${HN_API_BASE}/topstories.json`,
    fetchFn
  );

  const selectedIds = Array.isArray(topIds) ? topIds.slice(0, limit) : [];
  if (selectedIds.length === 0) return [];

  const settled = await Promise.allSettled(
    selectedIds.map((id) =>
      fetchJsonWithTimeout<RawHnItem>(`${HN_API_BASE}/item/${id}.json`, fetchFn)
    )
  );

  const items: DiscoverFeedItem[] = [];
  for (const result of settled) {
    if (result.status !== 'fulfilled') continue;
    const normalized = normalizeHnStory(result.value, source);
    if (normalized) items.push(normalized);
  }

  return items;
}
