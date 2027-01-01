import type { LanguageModel } from 'ai';
import { describe, expect, it, vi } from 'vitest';
import {
  createDiscoverBookmarkSchema,
  createFeedSourceSchema,
  createWishlistItemSchema,
  generateBookPicksSchema,
  generateDigestSchema,
  updateWishlistItemSchema,
} from '@/lib/api/schemas';
import {
  extractJsonObject,
  generateVerifiedBookPicks,
  parseBookPicksOutput,
  parseDigestOutput,
  selectHeadlinesForDigest,
} from '@/lib/discover/ai-discover';
import type { DiscoverFeedItem, MetadataCandidate } from '@/types/domain';

vi.mock('ai', () => ({
  generateText: vi.fn(async () => ({
    text: JSON.stringify({
      picks: [
        {
          title: 'Designing Data-Intensive Applications',
          author: 'Martin Kleppmann',
          reason: '系统工程与分布式存储领域的必读经典。',
          tags: ['系统工程', '分布式'],
        },
        {
          title: 'The Chip War',
          author: 'Chris Miller',
          reason: '梳理全球半导体产业链博弈的精彩非虚构作品。',
          tags: ['科技史', '芯片'],
        },
      ],
    }),
  })),
}));

function makeItem(
  idx: number,
  language: 'zh' | 'en'
): DiscoverFeedItem {
  return {
    id: `item-${idx}`,
    title: `Headline ${idx}`,
    url: `https://news.example.com/${language}/${idx}`,
    summary: `Summary ${idx}`,
    sourceId: `src-${language}`,
    sourceName: language === 'zh' ? '少数派' : 'Hacker News',
    language,
    category: 'tech',
    publishedAt: '2027-01-01T10:00:00.000Z',
    discussionUrl: null,
    score: null,
    bookmarked: false,
    bookmarkId: null,
  };
}

describe('Discover AI Daily Digest, Book Picks & Schemas (TC-DISC-04, TC-DISC-05)', () => {
  it('selects a balanced bilingual set of headlines for Daily Digest', () => {
    const items = [
      ...Array.from({ length: 15 }, (_, i) => makeItem(i, 'en')),
      ...Array.from({ length: 15 }, (_, i) => makeItem(i + 100, 'zh')),
    ];
    const selected = selectHeadlinesForDigest(items, 10);
    expect(selected).toHaveLength(10);
    expect(selected.filter((i) => i.language === 'zh')).toHaveLength(5);
    expect(selected.filter((i) => i.language === 'en')).toHaveLength(5);
  });

  it('parses fenced JSON digest output and resolves real candidate URLs strictly by index', () => {
    const candidates = [makeItem(1, 'en'), makeItem(2, 'zh')];
    const rawLlm = [
      '```json',
      JSON.stringify({
        summaryMarkdown: '今日科技圈聚焦本地 AI 与系统架构优化。',
        highlights: [
          { index: 1, title: '头条一中文标题', takeaway: '关键结论一' },
          { index: 99, title: '幻觉索引应被忽略', takeaway: '不会出现' },
          { index: 2, title: '头条二标题', takeaway: '关键结论二' },
        ],
      }),
      '```',
    ].join('\n');

    const digest = parseDigestOutput(rawLlm, candidates);
    expect(digest.summaryMarkdown).toContain('本地 AI');
    expect(digest.highlights).toHaveLength(2);
    expect(digest.highlights[0].url).toBe('https://news.example.com/en/1');
    expect(digest.highlights[1].url).toBe('https://news.example.com/zh/2');
    expect(digest.sourceCount).toBe(2);
  });

  it('extracts JSON safely and parses AI book picks cleanly', () => {
    expect(extractJsonObject('invalid text')).toBeNull();
    const picks = parseBookPicksOutput(
      'Here you go: {"picks":[{"title":"Deep Work","author":"Cal Newport","reason":"Great focus guide","tags":["Focus"]}]}'
    );
    expect(picks).toHaveLength(1);
    expect(picks[0].title).toBe('Deep Work');
  });

  it('enriches AI book picks concurrently via Google Books / Open Library metadata (TC-DISC-05)', async () => {
    const mockMetadataLookup = vi.fn(
      async ({ query }: { query?: string }): Promise<MetadataCandidate[]> => {
        if (query?.includes('Designing Data-Intensive')) {
          return [
            {
              provider: 'google_books',
              title: 'Designing Data-Intensive Applications',
              author: 'Martin Kleppmann',
              description: 'The big ideas behind reliable, scalable, and maintainable systems.',
              coverUrl: 'https://books.example.com/ddia.jpg',
              isbn: '9781449373320',
            },
          ];
        }
        return [];
      }
    );

    const picks = await generateVerifiedBookPicks({
      topics: ['系统工程'],
      prompt: '分布式与芯片史',
      bookshelfBooks: [{ title: 'Clean Code', author: 'Robert C. Martin' }],
      locale: 'zh',
      model: {} as LanguageModel,
      metadataLookupFn: mockMetadataLookup,
    });

    expect(picks).toHaveLength(2);
    expect(picks[0].verified).toBe(true);
    expect(picks[0].coverUrl).toBe('https://books.example.com/ddia.jpg');
    expect(picks[0].isbn).toBe('9781449373320');
    expect(picks[1].verified).toBe(false);
    expect(picks[1].coverUrl).toBeNull();
  });

  it('validates Discover & Wishlist zod schemas strictly', () => {
    expect(
      createFeedSourceSchema.parse({ url: 'https://sspai.com/feed', language: 'zh' })
        .language
    ).toBe('zh');

    expect(
      createDiscoverBookmarkSchema.parse({
        url: 'https://news.ycombinator.com/item?id=1',
        title: 'HN Item',
        sourceName: 'Hacker News',
        language: 'en',
      }).title
    ).toBe('HN Item');

    expect(generateDigestSchema.parse({ date: '2027-01-01', force: true }).force).toBe(
      true
    );

    expect(
      generateBookPicksSchema.parse({ topics: ['AI'], includeBookshelf: true })
        .includeBookshelf
    ).toBe(true);

    expect(
      createWishlistItemSchema.parse({ title: 'Sapiens', source: 'manual' }).source
    ).toBe('manual');

    expect(updateWishlistItemSchema.parse({ status: 'acquired' }).status).toBe(
      'acquired'
    );
  });
});
