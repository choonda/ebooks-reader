import { XMLParser } from 'fast-xml-parser';
import { AppError } from '@/lib/api/errors';
import { safeFetch, type SafeFetchOptions } from '@/lib/security/ssrf';
import type { BookFormat, DiscoverItem } from '@/types/domain';

export interface OpdsNavigationLink {
  title: string;
  href: string;
  rel?: string;
}

export interface OpdsFeedResult {
  feedTitle: string;
  navigationLinks: OpdsNavigationLink[];
  items: DiscoverItem[];
}

interface RawOpdsLink {
  '@_href'?: string;
  '@_type'?: string;
  '@_rel'?: string;
  '@_title'?: string;
}

interface RawOpdsAuthor {
  name?: string | { '#text'?: string };
}

interface RawOpdsEntry {
  id?: string | { '#text'?: string };
  title?: string | { '#text'?: string };
  summary?: string | { '#text'?: string };
  content?: string | { '#text'?: string };
  'dc:language'?: string | { '#text'?: string };
  'dcterms:language'?: string | { '#text'?: string };
  author?: RawOpdsAuthor | RawOpdsAuthor[];
  link?: RawOpdsLink | RawOpdsLink[];
}

interface RawOpdsFeed {
  feed?: {
    title?: string | { '#text'?: string };
    link?: RawOpdsLink | RawOpdsLink[];
    entry?: RawOpdsEntry | RawOpdsEntry[];
  };
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  parseTagValue: false,
  removeNSPrefix: false,
});

function toArray<T>(value: T | T[] | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function extractText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object' && '#text' in value) {
    const text = (value as { '#text'?: unknown })['#text'];
    return typeof text === 'string' ? text.trim() : '';
  }
  return '';
}

function resolveHref(href: string | undefined, baseUrl: string): string | null {
  if (!href?.trim()) return null;
  try {
    const resolved = new URL(href.trim(), baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

function detectBookFormat(mimeType: string | undefined, href: string): BookFormat | null {
  const mime = (mimeType ?? '').toLowerCase();
  const lowerHref = href.toLowerCase();

  if (mime.includes('application/epub+zip') || lowerHref.endsWith('.epub')) {
    return 'epub';
  }
  if (mime.includes('application/pdf') || lowerHref.endsWith('.pdf')) {
    return 'pdf';
  }
  return null;
}

function isAcquisitionLink(link: RawOpdsLink): boolean {
  const rel = (link['@_rel'] ?? '').toLowerCase();
  const type = (link['@_type'] ?? '').toLowerCase();
  if (rel.includes('acquisition/buy') || rel.includes('acquisition/borrow')) {
    return false;
  }
  if (rel.includes('acquisition')) {
    return true;
  }
  return type.includes('application/epub+zip') || type.includes('application/pdf');
}

function isNavigationFeedLink(link: RawOpdsLink): boolean {
  const type = (link['@_type'] ?? '').toLowerCase();
  const rel = (link['@_rel'] ?? '').toLowerCase();

  if (rel === 'self' || rel === 'search') {
    return false;
  }

  return (
    type.includes('application/atom+xml') ||
    type.includes('profile=opds-catalog') ||
    rel === 'subsection' ||
    rel === 'next' ||
    rel === 'previous' ||
    rel === 'start'
  );
}

function stripHtmlTags(raw: string): string {
  return raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseOpdsXml(xmlText: string, baseUrl: string): OpdsFeedResult {
  let parsed: RawOpdsFeed;
  try {
    parsed = xmlParser.parse(xmlText) as RawOpdsFeed;
  } catch {
    throw new AppError('UPSTREAM_ERROR', 'OPDS feed is not valid XML.', 502);
  }

  const feed = parsed?.feed;
  if (!feed) {
    throw new AppError(
      'UPSTREAM_ERROR',
      'OPDS document does not contain an Atom <feed> root element.',
      502
    );
  }

  const feedTitle = extractText(feed.title) || 'OPDS Catalog';
  const navigationLinks: OpdsNavigationLink[] = [];
  const seenNavHrefs = new Set<string>();
  const items: DiscoverItem[] = [];

  // Top-level feed pagination / navigation links
  for (const link of toArray(feed.link)) {
    const rel = (link['@_rel'] ?? '').toLowerCase();
    if (!isNavigationFeedLink(link)) continue;
    const href = resolveHref(link['@_href'], baseUrl);
    if (!href || seenNavHrefs.has(href)) continue;

    const label =
      link['@_title']?.trim() ||
      (rel === 'next'
        ? 'Next Page'
        : rel === 'previous'
          ? 'Previous Page'
          : rel === 'start'
            ? 'Catalog Home'
            : null);

    if (label) {
      seenNavHrefs.add(href);
      navigationLinks.push({ title: label, href, rel: rel || undefined });
    }
  }

  // Feed entries: either acquisition entries (books) or navigation subsections
  for (const entry of toArray(feed.entry)) {
    const entryTitle = extractText(entry.title);
    const links = toArray(entry.link);

    // Pick best acquisition link (prefer EPUB over PDF)
    let bestFormat: BookFormat | null = null;
    let bestDownloadUrl: string | null = null;
    let coverUrl: string | null = null;

    for (const link of links) {
      const href = resolveHref(link['@_href'], baseUrl);
      if (!href) continue;

      const rel = (link['@_rel'] ?? '').toLowerCase();
      const type = (link['@_type'] ?? '').toLowerCase();

      if (
        !coverUrl &&
        (rel.includes('opds-spec.org/image') ||
          rel.includes('thumbnail') ||
          type.startsWith('image/'))
      ) {
        coverUrl = href;
        continue;
      }

      if (isAcquisitionLink(link)) {
        const format = detectBookFormat(link['@_type'], href);
        if (format === 'epub' && bestFormat !== 'epub') {
          bestFormat = 'epub';
          bestDownloadUrl = href;
        } else if (format === 'pdf' && !bestFormat) {
          bestFormat = 'pdf';
          bestDownloadUrl = href;
        }
      }
    }

    if (bestFormat && bestDownloadUrl) {
      const authors = toArray(entry.author)
        .map((a) => extractText(a.name))
        .filter(Boolean);

      const rawDesc = extractText(entry.summary) || extractText(entry.content);
      const description = rawDesc ? stripHtmlTags(rawDesc).slice(0, 600) : null;
      const language =
        extractText(entry['dc:language']) ||
        extractText(entry['dcterms:language']) ||
        null;

      items.push({
        sourceType: 'opds',
        sourceExternalId: extractText(entry.id) || null,
        title: entryTitle || 'Untitled Book',
        author: authors.length > 0 ? authors.join(', ') : 'Unknown',
        description,
        coverUrl,
        language,
        format: bestFormat,
        downloadUrl: bestDownloadUrl,
      });
      continue;
    }

    // Otherwise check if entry acts as a navigation category link
    const navLink = links.find((link) => isNavigationFeedLink(link));
    if (navLink) {
      const href = resolveHref(navLink['@_href'], baseUrl);
      if (href && !seenNavHrefs.has(href)) {
        seenNavHrefs.add(href);
        navigationLinks.push({
          title: entryTitle || navLink['@_title']?.trim() || href,
          href,
          rel: navLink['@_rel'],
        });
      }
    }
  }

  return {
    feedTitle,
    navigationLinks,
    items,
  };
}

export async function fetchOpdsFeed(
  feedUrl: string,
  options?: SafeFetchOptions
): Promise<OpdsFeedResult> {
  const { response, finalUrl } = await safeFetch(feedUrl, {
    ...options,
    headers: {
      Accept: 'application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      ...(options?.headers ?? {}),
    },
  });

  if (response.status === 429) {
    throw new AppError('UPSTREAM_RATE_LIMIT', 'OPDS server rate limited the request.', 429);
  }

  if (!response.ok) {
    throw new AppError(
      'UPSTREAM_ERROR',
      `OPDS server returned HTTP ${response.status}.`,
      502
    );
  }

  const xmlText = await response.text();
  return parseOpdsXml(xmlText, finalUrl);
}
