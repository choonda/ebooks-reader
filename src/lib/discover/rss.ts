import crypto from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { AppError } from '@/lib/api/errors';
import {
  readResponseWithSizeLimit,
  safeFetch,
  type SafeFetchOptions,
} from '@/lib/security/ssrf';
import type { DiscoverFeedItem, DiscoverFeedSource, FeedLanguage } from '@/types/domain';

const MAX_RSS_BYTES = 3 * 1024 * 1024; // 3 MB
const RSS_FETCH_TIMEOUT_MS = 10_000;
const MAX_ITEMS_PER_FEED = 18;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  parseTagValue: false,
  removeNSPrefix: false,
});

interface RawAtomLink {
  '@_href'?: string;
  '@_rel'?: string;
  '@_type'?: string;
}

interface RawAtomEntry {
  id?: unknown;
  title?: unknown;
  link?: RawAtomLink | RawAtomLink[] | string;
  summary?: unknown;
  content?: unknown;
  published?: unknown;
  updated?: unknown;
}

interface RawRssItem {
  guid?: unknown;
  title?: unknown;
  link?: unknown;
  description?: unknown;
  'content:encoded'?: unknown;
  pubDate?: unknown;
  'dc:date'?: unknown;
}

interface RawFeedDoc {
  rss?: {
    channel?: {
      title?: unknown;
      item?: RawRssItem | RawRssItem[];
    };
  };
  'rdf:RDF'?: {
    channel?: {
      title?: unknown;
    };
    item?: RawRssItem | RawRssItem[];
  };
  feed?: {
    title?: unknown;
    entry?: RawAtomEntry | RawAtomEntry[];
  };
}

function toArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function extractText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj['#text'] === 'string') return obj['#text'].trim();
    if (typeof obj['__cdata'] === 'string') return obj['__cdata'].trim();
  }
  return '';
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function stripHtmlToExcerpt(raw: string, maxLength = 260): string | null {
  if (!raw?.trim()) return null;
  const cleaned = decodeHtmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return null;
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`;
}

function resolveArticleUrl(rawHref: string | undefined, baseUrl: string): string | null {
  if (!rawHref?.trim()) return null;
  try {
    const resolved = new URL(rawHref.trim(), baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function normalizeDate(raw: string): string | null {
  if (!raw?.trim()) return null;
  const parsed = Date.parse(raw.trim());
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function pickAtomLink(link: RawAtomEntry['link'], baseUrl: string): string | null {
  if (typeof link === 'string') {
    return resolveArticleUrl(link, baseUrl);
  }
  const links = toArray(link);
  const alternate = links.find(
    (l) => !l['@_rel'] || l['@_rel'].toLowerCase() === 'alternate'
  );
  const target = alternate ?? links[0];
  return resolveArticleUrl(target?.['@_href'], baseUrl);
}

function buildItemId(sourceId: string, url: string): string {
  return crypto
    .createHash('sha1')
    .update(`${sourceId}:${url}`)
    .digest('hex')
    .slice(0, 16);
}

export interface ParsedRssFeed {
  feedTitle: string;
  items: DiscoverFeedItem[];
}

export interface RssParseContext {
  sourceId: string;
  sourceName: string;
  language: FeedLanguage;
  category: string;
  baseUrl: string;
}

/**
 * Parses an RSS 2.0, RSS 1.0/RDF, or Atom 1.0 XML feed into normalized DiscoverFeedItem[].
 */
export function parseRssOrAtomXml(
  xmlText: string,
  context: RssParseContext
): ParsedRssFeed {
  let doc: RawFeedDoc;
  try {
    doc = xmlParser.parse(xmlText) as RawFeedDoc;
  } catch {
    throw new AppError('UPSTREAM_ERROR', 'Feed response is not valid XML.', 502);
  }

  const items: DiscoverFeedItem[] = [];

  // RSS 2.0
  if (doc?.rss?.channel) {
    const channel = doc.rss.channel;
    const feedTitle = decodeHtmlEntities(extractText(channel.title)) || context.sourceName;

    for (const rawItem of toArray(channel.item).slice(0, MAX_ITEMS_PER_FEED)) {
      const title = decodeHtmlEntities(extractText(rawItem.title));
      const url = resolveArticleUrl(extractText(rawItem.link), context.baseUrl);
      if (!title || !url) continue;

      const rawSummary =
        extractText(rawItem.description) || extractText(rawItem['content:encoded']);
      const publishedAt = normalizeDate(
        extractText(rawItem.pubDate) || extractText(rawItem['dc:date'])
      );

      items.push({
        id: buildItemId(context.sourceId, url),
        title,
        url,
        summary: stripHtmlToExcerpt(rawSummary),
        sourceId: context.sourceId,
        sourceName: context.sourceName || feedTitle,
        language: context.language,
        category: context.category,
        publishedAt,
        discussionUrl: null,
        score: null,
        bookmarked: false,
        bookmarkId: null,
      });
    }

    return { feedTitle, items };
  }

  // RSS 1.0 / RDF
  if (doc?.['rdf:RDF']) {
    const rdf = doc['rdf:RDF'];
    const feedTitle = decodeHtmlEntities(extractText(rdf.channel?.title)) || context.sourceName;

    for (const rawItem of toArray(rdf.item).slice(0, MAX_ITEMS_PER_FEED)) {
      const title = decodeHtmlEntities(extractText(rawItem.title));
      const url = resolveArticleUrl(extractText(rawItem.link), context.baseUrl);
      if (!title || !url) continue;

      const rawSummary = extractText(rawItem.description);
      const publishedAt = normalizeDate(extractText(rawItem['dc:date']));

      items.push({
        id: buildItemId(context.sourceId, url),
        title,
        url,
        summary: stripHtmlToExcerpt(rawSummary),
        sourceId: context.sourceId,
        sourceName: context.sourceName || feedTitle,
        language: context.language,
        category: context.category,
        publishedAt,
        discussionUrl: null,
        score: null,
        bookmarked: false,
        bookmarkId: null,
      });
    }

    return { feedTitle, items };
  }

  // Atom 1.0
  if (doc?.feed) {
    const feed = doc.feed;
    const feedTitle = decodeHtmlEntities(extractText(feed.title)) || context.sourceName;

    for (const entry of toArray(feed.entry).slice(0, MAX_ITEMS_PER_FEED)) {
      const title = decodeHtmlEntities(extractText(entry.title));
      const url = pickAtomLink(entry.link, context.baseUrl);
      if (!title || !url) continue;

      const rawSummary = extractText(entry.summary) || extractText(entry.content);
      const publishedAt = normalizeDate(
        extractText(entry.published) || extractText(entry.updated)
      );

      items.push({
        id: buildItemId(context.sourceId, url),
        title,
        url,
        summary: stripHtmlToExcerpt(rawSummary),
        sourceId: context.sourceId,
        sourceName: context.sourceName || feedTitle,
        language: context.language,
        category: context.category,
        publishedAt,
        discussionUrl: null,
        score: null,
        bookmarked: false,
        bookmarkId: null,
      });
    }

    return { feedTitle, items };
  }

  throw new AppError(
    'UPSTREAM_ERROR',
    'URL does not appear to be a valid RSS or Atom XML feed.',
    502
  );
}

/**
 * Fetches and parses an external RSS/Atom feed with SSRF validation and size/timeout guards.
 */
export async function fetchRssSource(
  source: Pick<DiscoverFeedSource, 'id' | 'name' | 'url' | 'language' | 'category'>,
  options?: SafeFetchOptions
): Promise<ParsedRssFeed> {
  const { response, finalUrl } = await safeFetch(source.url, {
    timeoutMs: RSS_FETCH_TIMEOUT_MS,
    ...options,
    headers: {
      Accept:
        'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      ...(options?.headers ?? {}),
    },
  });

  if (response.status === 429) {
    throw new AppError('UPSTREAM_RATE_LIMIT', `${source.name} rate limited the request.`, 429);
  }

  if (!response.ok) {
    throw new AppError(
      'UPSTREAM_ERROR',
      `${source.name} returned HTTP ${response.status}.`,
      502
    );
  }

  const buffer = await readResponseWithSizeLimit(response, MAX_RSS_BYTES);
  const xmlText = buffer.toString('utf8');

  return parseRssOrAtomXml(xmlText, {
    sourceId: source.id,
    sourceName: source.name,
    language: source.language,
    category: source.category,
    baseUrl: finalUrl,
  });
}
