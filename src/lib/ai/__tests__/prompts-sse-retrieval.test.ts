import { describe, expect, it, vi } from 'vitest';
import {
  buildCatchUpSystemPrompt,
  buildExplainSystemPrompt,
  buildRagChatSystemPrompt,
  buildSummarizeSystemPrompt,
} from '@/lib/ai/prompts';
import { createAiSseResponse } from '@/lib/ai/sse';
import { retrieveLibraryCitations } from '@/lib/ai/retrieval';
import type { CitationItem } from '@/types/domain';

vi.mock('ai', () => ({
  embed: vi.fn(async () => ({ embedding: Array.from({ length: 768 }, () => 0.1) })),
  embedMany: vi.fn(async ({ values }: { values: string[] }) => ({
    embeddings: values.map(() => Array.from({ length: 768 }, () => 0.1)),
  })),
}));

import {
  embedSingleText,
  embedTexts,
  formatVectorLiteral,
  tryGenerateHighlightEmbedding,
} from '@/lib/ai/embeddings';

const sampleCitations: CitationItem[] = [
  {
    id: 'cit-1',
    sourceType: 'chunk',
    bookId: 'book-1',
    bookTitle: 'Deep Work',
    chapterTitle: 'Rule #1',
    snippet: 'Work deeply to build rare skills.',
    locator: { type: 'epub', cfi: 'epubcfi(/6/4!/4/2)' },
  },
];

describe('AI prompts, SSE framing, embeddings & cross-library retrieval', () => {
  it('constructs grounded prompts for rag, catch-up, explain/translate, and summarize', () => {
    const rag = buildRagChatSystemPrompt({
      scope: 'library',
      locale: 'zh',
      spoilerFree: true,
      currentProgressPct: 0.4,
      citations: sampleCitations,
    });
    expect(rag).toContain('简体中文');
    expect(rag).toContain('40%');
    expect(rag).toContain('cit-1');

    const catchUp = buildCatchUpSystemPrompt({
      bookTitle: 'Deep Work',
      bookAuthor: 'Cal Newport',
      currentProgressPct: 0.35,
      locale: 'en',
      citations: sampleCitations,
    });
    expect(catchUp).toContain('<= 35%');

    const translate = buildExplainSystemPrompt({
      bookTitle: 'Deep Work',
      mode: 'translate',
      targetLanguage: 'zh',
      currentProgressPct: 0.5,
      locale: 'zh',
      citations: [],
    });
    expect(translate).toContain('Simplified Chinese');

    const summary = buildSummarizeSystemPrompt({
      bookTitle: 'Deep Work',
      chapterTitle: 'Chapter 1',
      locale: 'en',
    });
    expect(summary).toContain('Chapter 1');
  });

  it('streams citations, delta, done, and mid-stream error SSE frames cleanly', async () => {
    const okRes = createAiSseResponse({
      conversationId: 'conv-1',
      citations: sampleCitations,
      textStream: (async function* () {
        yield 'Hello ';
        yield '[cite:cit-1]';
      })(),
      getUsage: async () => ({ promptTokens: 100, completionTokens: 12 }),
      onComplete: async () => ({ messageId: 'msg-1' }),
    });

    const text = await okRes.text();
    expect(text).toContain('event: citations');
    expect(text).toContain('event: delta');
    expect(text).toContain('event: done');
    expect(text).toContain('"messageId":"msg-1"');

    const errRes = createAiSseResponse({
      citations: [],
      textStream: (async function* () {
        yield 'partial';
        const rateErr = Object.assign(new Error('Too many requests'), {
          statusCode: 429,
        });
        throw rateErr;
      })(),
    });
    const errText = await errRes.text();
    expect(errText).toContain('event: error');
    expect(errText).toContain('UPSTREAM_RATE_LIMIT');

    const fullStreamErrRes = createAiSseResponse({
      citations: [],
      fullStream: (async function* () {
        yield { type: 'error', error: new Error('Invalid API key') };
      })(),
    });
    const fullStreamErrText = await fullStreamErrRes.text();
    expect(fullStreamErrText).toContain('event: error');
    expect(fullStreamErrText).toContain('Invalid API key');

    const emptyRes = createAiSseResponse({
      citations: [],
      fullStream: (async function* () {
        yield { type: 'finish' };
      })(),
    });
    const emptyText = await emptyRes.text();
    expect(emptyText).toContain('EMPTY_RESPONSE');
  });

  it('generates 768-dim embeddings and retrieves cross-library knowledge', async () => {
    const prevKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-gemini-key';

    try {
      const vecs = await embedTexts(['hello', 'world']);
      expect(vecs).toHaveLength(2);
      expect(vecs[0]).toHaveLength(768);
      expect(await embedTexts([])).toEqual([]);

      const single = await embedSingleText('query');
      expect(single).toHaveLength(768);
      expect(formatVectorLiteral([0.1, Number.NaN, 0.2])).toBe('[0.1,0,0.2]');

      const hlVec = await tryGenerateHighlightEmbedding('Quote', 'Note');
      expect(hlVec?.startsWith('[')).toBe(true);

      const mockSupabase = {
        rpc: vi.fn(async () => ({
          data: [
            {
              id: 'hl-99',
              source_type: 'highlight',
              book_id: 'book-2',
              book_title: '置身事内',
              chapter_title: '第一章',
              content: '地方政府与财政激励',
              locator: { type: 'pdf', page: 12 },
              similarity: 0.91,
            },
          ],
          error: null,
        })),
      };

      const hits = await retrieveLibraryCitations({
        supabase: mockSupabase as never,
        queryText: '财政',
        matchCount: 5,
      });
      expect(hits).toHaveLength(1);
      expect(hits[0].sourceType).toBe('highlight');
    } finally {
      if (prevKey === undefined) delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      else process.env.GOOGLE_GENERATIVE_AI_API_KEY = prevKey;
    }
  });
});
