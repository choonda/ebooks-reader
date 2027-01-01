import { AppError } from '@/lib/api/errors';
import type { DiscoverItem } from '@/types/domain';

const GUTENDEX_API_BASE = 'https://gutendex.com/books/';

interface GutendexAuthor {
  name?: string;
}

interface GutendexBook {
  id: number;
  title?: string;
  authors?: GutendexAuthor[];
  summaries?: string[];
  subjects?: string[];
  languages?: string[];
  formats?: Record<string, string>;
}

interface GutendexApiResponse {
  count?: number;
  next?: string | null;
  results?: GutendexBook[];
}

export interface GutendexSearchResult {
  count: number;
  nextPage: number | null;
  items: DiscoverItem[];
}

function pickEpubUrl(formats: Record<string, string> | undefined): string | null {
  if (!formats) return null;

  // Prefer standard EPUB3 / EPUB2 download links
  const candidates = [
    formats['application/epub+zip'],
    ...Object.entries(formats)
      .filter(([mime]) => mime.toLowerCase().startsWith('application/epub+zip'))
      .map(([, url]) => url),
  ].filter((url): url is string => Boolean(url && /^https?:\/\//i.test(url)));

  return candidates[0] ?? null;
}

function formatAuthorName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Unknown';
  // Convert "Austen, Jane" -> "Jane Austen" when a single comma exists
  const parts = trimmed.split(',').map((p) => p.trim());
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${parts[1]} ${parts[0]}`;
  }
  return trimmed;
}

export function normalizeGutendexResponse(
  payload: GutendexApiResponse,
  currentPage: number
): GutendexSearchResult {
  const results = Array.isArray(payload.results) ? payload.results : [];
  const items: DiscoverItem[] = [];

  for (const book of results) {
    const downloadUrl = pickEpubUrl(book.formats);
    if (!downloadUrl) continue;

    const authors = (book.authors ?? [])
      .map((a) => (a.name ? formatAuthorName(a.name) : ''))
      .filter(Boolean);

    const coverUrl =
      book.formats?.['image/jpeg'] ||
      book.formats?.['image/png'] ||
      null;

    const description =
      book.summaries?.[0] ||
      (book.subjects && book.subjects.length > 0
        ? book.subjects.slice(0, 3).join(' · ')
        : null);

    items.push({
      sourceType: 'gutendex',
      sourceExternalId: String(book.id),
      title: book.title?.trim() || `Gutenberg #${book.id}`,
      author: authors.length > 0 ? authors.join(', ') : 'Unknown',
      description,
      coverUrl,
      language: book.languages?.[0] ?? null,
      format: 'epub',
      downloadUrl,
    });
  }

  return {
    count: typeof payload.count === 'number' ? payload.count : items.length,
    nextPage: payload.next ? currentPage + 1 : null,
    items,
  };
}

export async function searchGutendex(
  params: { q?: string; languages?: string; page?: number },
  fetchFn: typeof fetch = fetch
): Promise<GutendexSearchResult> {
  const page = params.page && params.page >= 1 ? Math.floor(params.page) : 1;
  const url = new URL(GUTENDEX_API_BASE);
  url.searchParams.set('mime_type', 'application/epub+zip');
  url.searchParams.set('page', String(page));

  if (params.q?.trim()) {
    url.searchParams.set('search', params.q.trim());
  }
  if (params.languages?.trim()) {
    url.searchParams.set('languages', params.languages.trim());
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetchFn(url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ebooks-reader/0.1',
      },
      signal: controller.signal,
    });

    if (res.status === 429) {
      throw new AppError(
        'UPSTREAM_RATE_LIMIT',
        'Gutendex rate limit reached. Please retry shortly.',
        429
      );
    }

    if (!res.ok) {
      throw new AppError(
        'UPSTREAM_ERROR',
        `Gutendex returned HTTP ${res.status}.`,
        502
      );
    }

    const data = (await res.json()) as GutendexApiResponse;
    return normalizeGutendexResponse(data, page);
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new AppError(
        'UPSTREAM_ERROR',
        'Gutendex request timed out (>25s). Public Gutenberg servers can be slow—please retry or try a shorter English keyword (e.g. "alice", "pride").',
        504
      );
    }
    throw new AppError(
      'UPSTREAM_ERROR',
      err instanceof Error ? err.message : 'Failed to query Gutendex catalog.',
      502
    );
  } finally {
    clearTimeout(timer);
  }
}
