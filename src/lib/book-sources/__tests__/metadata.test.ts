import { describe, expect, it, vi } from 'vitest';
import { searchMetadataCandidates } from '@/lib/book-sources/metadata';

describe('Metadata enrichment client (TC-ING-05)', () => {
  it('returns Google Books candidates when available', async () => {
    const mockFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [
            {
              volumeInfo: {
                title: 'Deep Work',
                authors: ['Cal Newport'],
                description: 'Rules for focused success in a distracted world.',
                imageLinks: {
                  thumbnail: 'http://books.google.com/books/content?id=123',
                },
                industryIdentifiers: [
                  { type: 'ISBN_13', identifier: '9781455586691' },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const candidates = await searchMetadataCandidates(
      { query: 'Deep Work Cal Newport' },
      { fetchFn: mockFetch as unknown as typeof fetch }
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(candidates).toEqual([
      {
        provider: 'google_books',
        title: 'Deep Work',
        author: 'Cal Newport',
        description: 'Rules for focused success in a distracted world.',
        coverUrl: 'https://books.google.com/books/content?id=123',
        isbn: '9781455586691',
      },
    ]);
  });

  it('gracefully falls back to Open Library when Google Books returns 0 items', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ totalItems: 0 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            docs: [
              {
                title: '置身事内',
                author_name: ['兰小欢'],
                first_sentence: ['中国政府与经济发展。'],
                cover_i: 123456,
                isbn: ['9787208171336'],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const candidates = await searchMetadataCandidates(
      { query: '置身事内' },
      { fetchFn: mockFetch as unknown as typeof fetch }
    );

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(candidates).toEqual([
      {
        provider: 'open_library',
        title: '置身事内',
        author: '兰小欢',
        description: '中国政府与经济发展。',
        coverUrl: 'https://covers.openlibrary.org/b/id/123456-M.jpg',
        isbn: '9787208171336',
      },
    ]);
  });
});
