import { describe, expect, it, vi } from 'vitest';
import { searchGutendex } from '@/lib/book-sources/gutendex';

describe('Gutendex catalog client (TC-ING-03)', () => {
  it('returns normalized DiscoverItem[] with EPUB download URLs and formatted author names', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          count: 42,
          next: 'https://gutendex.com/books/?page=2&search=austen',
          results: [
            {
              id: 1342,
              title: 'Pride and Prejudice',
              authors: [{ name: 'Austen, Jane' }],
              subjects: ['England -- Fiction', 'Love stories'],
              languages: ['en'],
              formats: {
                'application/epub+zip': 'https://www.gutenberg.org/ebooks/1342.epub3.images',
                'image/jpeg': 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
              },
            },
            {
              id: 9999,
              title: 'Text Only Without EPUB',
              authors: [{ name: 'Anonymous' }],
              languages: ['en'],
              formats: {
                'text/plain': 'https://www.gutenberg.org/ebooks/9999.txt',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const result = await searchGutendex(
      { q: 'austen', languages: 'en', page: 1 },
      mockFetch as unknown as typeof fetch
    );

    expect(result.count).toBe(42);
    expect(result.nextPage).toBe(2);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual({
      sourceType: 'gutendex',
      sourceExternalId: '1342',
      title: 'Pride and Prejudice',
      author: 'Jane Austen',
      description: 'England -- Fiction · Love stories',
      coverUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
      language: 'en',
      format: 'epub',
      downloadUrl: 'https://www.gutenberg.org/ebooks/1342.epub3.images',
    });
  });

  it('maps HTTP 429 to UPSTREAM_RATE_LIMIT', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response('Too Many Requests', { status: 429 })
    );

    await expect(
      searchGutendex({ q: 'austen' }, mockFetch as unknown as typeof fetch)
    ).rejects.toMatchObject({ code: 'UPSTREAM_RATE_LIMIT', status: 429 });
  });
});
