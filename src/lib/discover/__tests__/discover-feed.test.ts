import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aggregateFeedSources,
  clearFeedCache,
  FEED_CACHE_TTL_MS,
} from '@/lib/discover/aggregator';
import { fetchHackerNewsSource, normalizeHnStory } from '@/lib/discover/hackernews';
import { fetchRssSource, parseRssOrAtomXml } from '@/lib/discover/rss';
import type { DiscoverFeedItem, DiscoverFeedSource } from '@/types/domain';

const SAMPLE_RSS_2 = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Engineering Weekly</title>
    <item>
      <title>Zero-Copy Parsing in TypeScript</title>
      <link>https://blog.example.com/zero-copy</link>
      <description><![CDATA[<p>Benchmarks &amp; patterns for <b>fast</b> parsers.</p>]]></description>
      <pubDate>Thu, 01 Jan 2027 10:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const SAMPLE_ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>阮一峰的网络日志</title>
  <entry>
    <title>科技爱好者周刊（第 400 期）</title>
    <link rel="alternate" href="https://www.ruanyifeng.com/blog/2027/01/weekly-400.html" />
    <summary type="html">&lt;p&gt;本周值得分享的科技内容与开源项目。&lt;/p&gt;</summary>
    <published>2027-01-01T09:00:00Z</published>
  </entry>
</feed>`;

const EN_SOURCE: DiscoverFeedSource = {
  id: 'src-en',
  presetKey: 'the_verge',
  name: 'Engineering Weekly',
  sourceType: 'rss',
  url: 'https://blog.example.com/rss.xml',
  language: 'en',
  category: 'tech',
  enabled: true,
  isBuiltin: true,
};

const ZH_SOURCE: DiscoverFeedSource = {
  id: 'src-zh',
  presetKey: 'ruanyifeng',
  name: '阮一峰科技爱好者周刊',
  sourceType: 'rss',
  url: 'https://www.ruanyifeng.com/blog/atom.xml',
  language: 'zh',
  category: 'dev',
  enabled: true,
  isBuiltin: true,
};

describe('Discover RSS/Atom, Hacker News & Aggregator (TC-DISC-01, TC-DISC-02)', () => {
  beforeEach(() => {
    clearFeedCache();
  });

  it('parses RSS 2.0 XML and strips HTML into clean excerpts', () => {
    const parsed = parseRssOrAtomXml(SAMPLE_RSS_2, {
      sourceId: EN_SOURCE.id,
      sourceName: EN_SOURCE.name,
      language: 'en',
      category: 'tech',
      baseUrl: EN_SOURCE.url,
    });

    expect(parsed.feedTitle).toBe('Engineering Weekly');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].title).toBe('Zero-Copy Parsing in TypeScript');
    expect(parsed.items[0].summary).toBe('Benchmarks & patterns for fast parsers.');
    expect(parsed.items[0].publishedAt).toBe('2027-01-01T10:00:00.000Z');
  });

  it('parses Atom 1.0 XML feeds cleanly for Chinese tech blogs', () => {
    const parsed = parseRssOrAtomXml(SAMPLE_ATOM, {
      sourceId: ZH_SOURCE.id,
      sourceName: ZH_SOURCE.name,
      language: 'zh',
      category: 'dev',
      baseUrl: ZH_SOURCE.url,
    });

    expect(parsed.feedTitle).toBe('阮一峰的网络日志');
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].url).toBe(
      'https://www.ruanyifeng.com/blog/2027/01/weekly-400.html'
    );
    expect(parsed.items[0].summary).toContain('本周值得分享的科技内容');
  });

  it('normalizes Hacker News stories and filters deleted/dead items', async () => {
    const hnSource = {
      id: 'src-hn',
      name: 'Hacker News',
      language: 'en' as const,
      category: 'tech',
    };

    const dead = normalizeHnStory({ id: 1, title: 'Removed', dead: true }, hnSource);
    expect(dead).toBeNull();

    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/topstories.json')) {
        return new Response(JSON.stringify([101, 102]), { status: 200 });
      }
      if (url.endsWith('/item/101.json')) {
        return new Response(
          JSON.stringify({
            id: 101,
            title: 'Show HN: Fast EPUB Reader',
            url: 'https://news.example.com/epub',
            score: 245,
            descendants: 64,
            by: 'alice',
            time: 1798790400,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ id: 102, deleted: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const items = await fetchHackerNewsSource(hnSource, mockFetch, 5);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Show HN: Fast EPUB Reader');
    expect(items[0].discussionUrl).toBe('https://news.ycombinator.com/item?id=101');
    expect(items[0].score).toBe(245);
  });

  it('blocks private LAN RSS URLs with SSRF_BLOCKED (TC-DISC-02)', async () => {
    await expect(
      fetchRssSource({
        id: 'private',
        name: 'Internal Feed',
        url: 'http://192.168.1.10/rss.xml',
        language: 'en',
        category: 'tech',
      })
    ).rejects.toMatchObject({
      code: 'SSRF_BLOCKED',
      status: 400,
    });
  });

  it('caches aggregated sources for 15 minutes, deduplicates URLs, filters by lang/q, and tolerates single-source failure', async () => {
    const fetchSpy = vi.fn(async (source: DiscoverFeedSource): Promise<DiscoverFeedItem[]> => {
      if (source.id === 'src-fail') {
        throw new Error('Upstream timeout');
      }
      if (source.id === 'src-en') {
        return [
          {
            id: '1',
            title: 'AI Compilers',
            url: 'https://example.com/shared/',
            summary: 'Deep dive into ML compilers',
            sourceId: source.id,
            sourceName: source.name,
            language: 'en',
            category: 'tech',
            publishedAt: '2027-01-01T10:00:00.000Z',
            discussionUrl: null,
            score: null,
            bookmarked: false,
            bookmarkId: null,
          },
        ];
      }
      return [
        {
          id: '2',
          title: 'AI 编译器综述',
          url: 'https://example.com/shared', // duplicate without trailing slash
          summary: 'Duplicate URL should be deduplicated',
          sourceId: source.id,
          sourceName: source.name,
          language: 'zh',
          category: 'dev',
          publishedAt: '2027-01-01T09:00:00.000Z',
          discussionUrl: null,
          score: null,
          bookmarked: false,
          bookmarkId: null,
        },
        {
          id: '3',
          title: '开源硬件生态观察',
          url: 'https://zh.example.com/hardware',
          summary: 'RISC-V 与边缘计算进展',
          sourceId: source.id,
          sourceName: source.name,
          language: 'zh',
          category: 'dev',
          publishedAt: '2027-01-01T11:00:00.000Z',
          discussionUrl: null,
          score: null,
          bookmarked: false,
          bookmarkId: null,
        },
      ];
    });

    const failingSource: DiscoverFeedSource = {
      ...EN_SOURCE,
      id: 'src-fail',
      name: 'Flaky Feed',
      url: 'https://flaky.example.com/rss',
    };

    const t0 = 1_798_800_000_000;
    const first = await aggregateFeedSources([EN_SOURCE, ZH_SOURCE, failingSource], {
      nowMs: t0,
      fetchSourceFn: fetchSpy,
    });

    expect(first.failedSources).toHaveLength(1);
    expect(first.failedSources[0].name).toBe('Flaky Feed');
    // Deduplicated 3 -> 2 items, sorted newest first (11:00 then 10:00)
    expect(first.items).toHaveLength(2);
    expect(first.items[0].title).toBe('开源硬件生态观察');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Second call within 15 minutes hits cache for EN_SOURCE & ZH_SOURCE
    const cachedRes = await aggregateFeedSources([EN_SOURCE, ZH_SOURCE], {
      lang: 'zh',
      q: 'RISC-V',
      nowMs: t0 + FEED_CACHE_TTL_MS - 1_000,
      fetchSourceFn: fetchSpy,
    });
    expect(cachedRes.items).toHaveLength(1);
    expect(cachedRes.items[0].language).toBe('zh');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Force refresh bypasses cache
    await aggregateFeedSources([EN_SOURCE], {
      refresh: true,
      nowMs: t0 + 1_000,
      fetchSourceFn: fetchSpy,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });
});
