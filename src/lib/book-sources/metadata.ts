import type { MetadataCandidate } from '@/types/domain';

interface GoogleBooksVolume {
  volumeInfo?: {
    title?: string;
    authors?: string[];
    description?: string;
    imageLinks?: {
      thumbnail?: string;
      smallThumbnail?: string;
    };
    industryIdentifiers?: Array<{
      type?: string;
      identifier?: string;
    }>;
  };
}

interface GoogleBooksResponse {
  items?: GoogleBooksVolume[];
}

interface OpenLibraryDoc {
  title?: string;
  author_name?: string[];
  first_sentence?: string | string[];
  cover_i?: number;
  isbn?: string[];
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[];
}

function upgradeToHttps(url: string | undefined): string | null {
  if (!url) return null;
  return url.replace(/^http:\/\//i, 'https://');
}

async function queryGoogleBooks(
  params: { query?: string; isbn?: string },
  fetchFn: typeof fetch,
  apiKey?: string
): Promise<MetadataCandidate[]> {
  const searchQuery = params.isbn?.trim()
    ? `isbn:${params.isbn.trim()}`
    : params.query?.trim() ?? '';

  if (!searchQuery) return [];

  const url = new URL('https://www.googleapis.com/books/v1/volumes');
  url.searchParams.set('q', searchQuery);
  url.searchParams.set('maxResults', '6');
  if (apiKey?.trim()) {
    url.searchParams.set('key', apiKey.trim());
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetchFn(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return [];
    }

    const payload = (await res.json()) as GoogleBooksResponse;
    const items = Array.isArray(payload.items) ? payload.items : [];

    return items
      .map((item): MetadataCandidate | null => {
        const info = item.volumeInfo;
        if (!info?.title) return null;

        const isbn13 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier;
        const isbn10 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_10')?.identifier;

        return {
          provider: 'google_books',
          title: info.title.trim(),
          author:
            info.authors && info.authors.length > 0
              ? info.authors.join(', ')
              : 'Unknown',
          description: info.description?.trim() ?? null,
          coverUrl: upgradeToHttps(
            info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail
          ),
          isbn: isbn13 ?? isbn10 ?? null,
        };
      })
      .filter((c): c is MetadataCandidate => c !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function queryOpenLibrary(
  params: { query?: string; isbn?: string },
  fetchFn: typeof fetch
): Promise<MetadataCandidate[]> {
  const url = new URL('https://openlibrary.org/search.json');
  if (params.isbn?.trim()) {
    url.searchParams.set('isbn', params.isbn.trim());
  } else if (params.query?.trim()) {
    url.searchParams.set('q', params.query.trim());
  } else {
    return [];
  }
  url.searchParams.set('limit', '6');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetchFn(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return [];
    }

    const payload = (await res.json()) as OpenLibraryResponse;
    const docs = Array.isArray(payload.docs) ? payload.docs : [];

    return docs
      .map((doc): MetadataCandidate | null => {
        if (!doc.title) return null;

        const firstSentence = Array.isArray(doc.first_sentence)
          ? doc.first_sentence[0]
          : doc.first_sentence;

        return {
          provider: 'open_library',
          title: doc.title.trim(),
          author:
            doc.author_name && doc.author_name.length > 0
              ? doc.author_name.slice(0, 3).join(', ')
              : 'Unknown',
          description: firstSentence?.trim() ?? null,
          coverUrl: doc.cover_i
            ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
            : null,
          isbn: doc.isbn?.[0] ?? null,
        };
      })
      .filter((c): c is MetadataCandidate => c !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Enriches book metadata via Google Books first, gracefully falling back to
 * Open Library when Google Books returns zero items or is unavailable.
 */
export async function searchMetadataCandidates(
  params: { query?: string; isbn?: string },
  options: { fetchFn?: typeof fetch; googleBooksApiKey?: string } = {}
): Promise<MetadataCandidate[]> {
  const fetchFn = options.fetchFn ?? fetch;
  const apiKey = options.googleBooksApiKey ?? process.env.GOOGLE_BOOKS_API_KEY;

  const googleCandidates = await queryGoogleBooks(params, fetchFn, apiKey);
  if (googleCandidates.length > 0) {
    return googleCandidates;
  }

  return queryOpenLibrary(params, fetchFn);
}
