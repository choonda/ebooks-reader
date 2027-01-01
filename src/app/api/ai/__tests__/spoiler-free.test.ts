import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const ALL_BOOK_CHUNKS = [
  {
    id: 'chunk-010',
    book_id: '22222222-2222-4222-8222-222222222222',
    book_title: 'Mystery Novel',
    chapter_title: 'Ch 1',
    content: 'The detective arrives in London.',
    progress_pct: 0.1,
    locator: { type: 'epub', cfi: 'epubcfi(/6/2!/4/2)' },
    similarity: 0.91,
  },
  {
    id: 'chunk-030',
    book_id: '22222222-2222-4222-8222-222222222222',
    book_title: 'Mystery Novel',
    chapter_title: 'Ch 3',
    content: 'A hidden letter is discovered in the library.',
    progress_pct: 0.3,
    locator: { type: 'epub', cfi: 'epubcfi(/6/6!/4/2)' },
    similarity: 0.89,
  },
  {
    id: 'chunk-035',
    book_id: '22222222-2222-4222-8222-222222222222',
    book_title: 'Mystery Novel',
    chapter_title: 'Ch 4',
    content: 'The butler gives a nervous alibi.',
    progress_pct: 0.35,
    locator: { type: 'epub', cfi: 'epubcfi(/6/8!/4/2)' },
    similarity: 0.88,
  },
  {
    id: 'chunk-036',
    book_id: '22222222-2222-4222-8222-222222222222',
    book_title: 'Mystery Novel',
    chapter_title: 'Ch 5',
    content: 'FUTURE SPOILER AT 36%: The secret twin enters.',
    progress_pct: 0.36,
    locator: { type: 'epub', cfi: 'epubcfi(/6/10!/4/2)' },
    similarity: 0.95,
  },
  {
    id: 'chunk-080',
    book_id: '22222222-2222-4222-8222-222222222222',
    book_title: 'Mystery Novel',
    chapter_title: 'Ch 18',
    content: 'ENDING SPOILER AT 80%: The detective himself was the mastermind!',
    progress_pct: 0.8,
    locator: { type: 'epub', cfi: 'epubcfi(/6/36!/4/2)' },
    similarity: 0.99,
  },
];

const mockRpc = vi.fn(
  async (
    fnName: string,
    args: { p_max_progress: number | null; p_book_id: string }
  ) => {
    expect(fnName).toBe('match_book_chunks');
    const filtered = ALL_BOOK_CHUNKS.filter(
      (c) => args.p_max_progress === null || c.progress_pct <= args.p_max_progress
    );
    return { data: filtered, error: null };
  }
);

const mockSupabase = {
  rpc: mockRpc,
  from: vi.fn((table: string) => {
    if (table === 'books') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: {
                id: '22222222-2222-4222-8222-222222222222',
                title: 'Mystery Novel',
                author: 'A. Christie',
                description: 'A classic mystery.',
                index_status: 'ready',
              },
              error: null,
            })),
          })),
        })),
      };
    }
    if (table === 'user_settings') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({ data: null, error: null })),
          })),
        })),
      };
    }
    throw new Error(`Unexpected table ${table}`);
  }),
};

const capturedStreamCalls: Array<{ system?: string; prompt?: string }> = [];

vi.mock('@/lib/supabase/server', () => ({
  requireAuthenticatedContext: vi.fn(async () => ({
    supabase: mockSupabase,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    },
  })),
}));

vi.mock('@/lib/ai/provider', () => ({
  resolveUserAiConfig: vi.fn(async () => ({
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite',
    customBaseUrl: null,
    locale: 'en',
  })),
  createChatModel: vi.fn(() => ({
    model: { mock: true },
    provider: 'gemini',
    modelId: 'gemini-3.5-flash-lite',
  })),
}));

vi.mock('@/lib/ai/embeddings', () => ({
  embedSingleText: vi.fn(async () => Array.from({ length: 768 }, () => 0.02)),
  formatVectorLiteral: (arr: number[]) => `[${arr.join(',')}]`,
}));

vi.mock('ai', () => ({
  streamText: vi.fn((opts: { system?: string; prompt?: string }) => {
    capturedStreamCalls.push(opts);
    return {
      textStream: (async function* () {
        yield 'Recap grounded in [cite:chunk-010] and [cite:chunk-035].';
      })(),
      usage: Promise.resolve({ inputTokens: 120, outputTokens: 25 }),
    };
  }),
}));

import { POST as catchUpPost } from '@/app/api/ai/catch-up/route';
import { POST as explainPost } from '@/app/api/ai/explain/route';

function postJson(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe('Database-enforced spoiler-free RAG (TC-AI-03)', () => {
  const bookId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    mockRpc.mockClear();
    capturedStreamCalls.length = 0;
  });

  it('POST /api/ai/catch-up passes p_max_progress=0.35 and excludes all chunks > 0.35', async () => {
    const res = await catchUpPost(
      postJson('http://localhost:3000/api/ai/catch-up', {
        bookId,
        currentProgressPct: 0.35,
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const sseBody = await res.text();
    expect(mockRpc).toHaveBeenCalledWith(
      'match_book_chunks',
      expect.objectContaining({
        p_book_id: bookId,
        p_max_progress: 0.35,
      })
    );

    // Zero spoiler chunks in SSE citation payload
    expect(sseBody).toContain('chunk-010');
    expect(sseBody).toContain('chunk-035');
    expect(sseBody).not.toContain('chunk-036');
    expect(sseBody).not.toContain('chunk-080');
    expect(sseBody).not.toContain('ENDING SPOILER');

    // Zero spoiler chunks in LLM system prompt
    const systemPrompt = capturedStreamCalls[0]?.system ?? '';
    expect(systemPrompt).toContain('chunk-035');
    expect(systemPrompt).not.toContain('FUTURE SPOILER');
    expect(systemPrompt).not.toContain('ENDING SPOILER');
  });

  it('POST /api/ai/explain enforces p_max_progress=0.35 and excludes future chunks', async () => {
    const res = await explainPost(
      postJson('http://localhost:3000/api/ai/explain', {
        bookId,
        selectedText: 'The butler gives a nervous alibi.',
        mode: 'context',
        currentProgressPct: 0.35,
      })
    );

    expect(res.status).toBe(200);
    const sseBody = await res.text();

    expect(mockRpc).toHaveBeenCalledWith(
      'match_book_chunks',
      expect.objectContaining({
        p_book_id: bookId,
        p_max_progress: 0.35,
      })
    );
    expect(sseBody).not.toContain('chunk-036');
    expect(sseBody).not.toContain('chunk-080');
    expect(capturedStreamCalls[0]?.system ?? '').not.toContain('ENDING SPOILER');
  });
});
