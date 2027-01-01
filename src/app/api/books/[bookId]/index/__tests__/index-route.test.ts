import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const storedChunks = new Map<string, Record<string, unknown>>();
const bookUpdateCalls: Array<Record<string, unknown>> = [];

const mockSupabase = {
  from: vi.fn((table: string) => {
    if (table === 'books') {
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({
              data: { id: '22222222-2222-4222-8222-222222222222' },
              error: null,
            })),
          })),
        })),
        update: vi.fn((payload: Record<string, unknown>) => {
          bookUpdateCalls.push(payload);
          return {
            eq: vi.fn(async () => ({ error: null })),
          };
        }),
      };
    }

    if (table === 'book_chunks') {
      return {
        upsert: vi.fn(
          async (
            rows: Array<{ book_id: string; chunk_index: number }>,
            opts: { onConflict: string }
          ) => {
            expect(opts.onConflict).toBe('book_id,chunk_index');
            for (const row of rows) {
              storedChunks.set(`${row.book_id}:${row.chunk_index}`, row);
            }
            return { error: null };
          }
        ),
        select: vi.fn(() => ({
          eq: vi.fn(async () => ({
            count: storedChunks.size,
            error: null,
          })),
        })),
      };
    }

    throw new Error(`Unexpected table ${table}`);
  }),
};

vi.mock('@/lib/supabase/server', () => ({
  requireAuthenticatedContext: vi.fn(async () => ({
    supabase: mockSupabase,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    },
  })),
}));

vi.mock('@/lib/ai/embeddings', () => ({
  embedTexts: vi.fn(async (texts: string[]) =>
    texts.map(() => Array.from({ length: 768 }, () => 0.01))
  ),
  formatVectorLiteral: (arr: number[]) => `[${arr.join(',')}]`,
}));

import { POST as indexPost } from '@/app/api/books/[bookId]/index/route';

function makeBatchReq(body: unknown): NextRequest {
  return new Request(
    'http://localhost:3000/api/books/22222222-2222-4222-8222-222222222222/index',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  ) as unknown as NextRequest;
}

describe('POST /api/books/[bookId]/index idempotency (TC-AI-02)', () => {
  const bookId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    storedChunks.clear();
    bookUpdateCalls.length = 0;
  });

  it('upserts batches idempotently on retry and transitions indexing -> ready (100%)', async () => {
    const batch1 = {
      totalChunks: 4,
      isFinalBatch: false,
      chunks: [
        {
          chunkIndex: 0,
          chapterTitle: 'Ch 1',
          content: 'Chunk zero content.',
          progressPct: 0,
          locator: { type: 'epub', cfi: 'epubcfi(/6/2!/4/2)' },
        },
        {
          chunkIndex: 1,
          chapterTitle: 'Ch 1',
          content: 'Chunk one content.',
          progressPct: 0.33,
          locator: { type: 'epub', cfi: 'epubcfi(/6/2!/4/4)' },
        },
      ],
    };

    const batch2 = {
      totalChunks: 4,
      isFinalBatch: true,
      chunks: [
        {
          chunkIndex: 2,
          chapterTitle: 'Ch 2',
          content: 'Chunk two content.',
          progressPct: 0.66,
          locator: { type: 'epub', cfi: 'epubcfi(/6/4!/4/2)' },
        },
        {
          chunkIndex: 3,
          chapterTitle: 'Ch 2',
          content: 'Chunk three content.',
          progressPct: 1,
          locator: { type: 'epub', cfi: 'epubcfi(/6/4!/4/4)' },
        },
      ],
    };

    // Batch 1 first attempt
    const res1 = await indexPost(makeBatchReq(batch1), {
      params: Promise.resolve({ bookId }),
    });
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({
      indexStatus: 'indexing',
      indexProgress: 50,
      indexedChunks: 2,
    });

    // Duplicate retry of Batch 1 -> must NOT create duplicate rows
    const resRetry = await indexPost(makeBatchReq(batch1), {
      params: Promise.resolve({ bookId }),
    });
    expect(resRetry.status).toBe(200);
    expect(await resRetry.json()).toEqual({
      indexStatus: 'indexing',
      indexProgress: 50,
      indexedChunks: 2,
    });
    expect(storedChunks.size).toBe(2);

    // Batch 2 (final) -> ready at 100%
    const res2 = await indexPost(makeBatchReq(batch2), {
      params: Promise.resolve({ bookId }),
    });
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({
      indexStatus: 'ready',
      indexProgress: 100,
      indexedChunks: 4,
    });
    expect(storedChunks.size).toBe(4);
    expect(bookUpdateCalls[bookUpdateCalls.length - 1]).toMatchObject({
      index_status: 'ready',
      index_progress: 100,
      total_chunks: 4,
    });
  });
});
