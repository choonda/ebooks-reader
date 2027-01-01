import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const mockRpc = vi.fn();

const mockSupabase = {
  rpc: mockRpc,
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

import { GET as searchGet } from '@/app/api/search/route';

function getReq(url: string): NextRequest {
  const req = new Request(url, { method: 'GET' }) as unknown as NextRequest;
  Object.defineProperty(req, 'nextUrl', { value: new URL(url) });
  return req;
}

describe('Cross-book FTS search API (TC-NOTE-03)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('matches Chinese query "深度工作" across chunks and highlights and returns jump locators', async () => {
    mockRpc.mockResolvedValueOnce({
      data: [
        {
          id: 'chunk-1',
          source_type: 'chunk',
          book_id: '22222222-2222-4222-8222-222222222222',
          book_title: '深度工作',
          chapter_title: '准则 1',
          snippet: '深度工作是一种在无干扰状态下专注进行职业活动的能力。',
          locator: {
            type: 'epub',
            cfi: 'epubcfi(/6/8!/4/2/1:0)',
            page: null,
            chapterTitle: '准则 1',
          },
          rank: 0.85,
        },
        {
          id: 'hl-1',
          source_type: 'highlight',
          book_id: '22222222-2222-4222-8222-222222222222',
          book_title: '深度工作',
          chapter_title: '准则 1',
          snippet: '深度工作 — 需要建立固定仪式感',
          locator: {
            type: 'epub',
            cfi: 'epubcfi(/6/8!/4/6/1:0)',
            page: null,
            chapterTitle: '准则 1',
          },
          rank: 0.92,
        },
      ],
      error: null,
    });

    const res = await searchGet(
      getReq('http://localhost:3000/api/search?q=%E6%B7%B1%E5%BA%A6%E5%B7%A5%E4%BD%9C')
    );

    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('search_library_fts', {
      p_query: '深度工作',
      p_limit: 30,
      p_book_id: null,
    });

    const body = await res.json();
    expect(body.results).toHaveLength(2);
    expect(body.results[0].locator.cfi).toBe('epubcfi(/6/8!/4/2/1:0)');
    expect(body.results[1].sourceType).toBe('highlight');
  });

  it('returns 400 VALIDATION_ERROR when query parameter q is missing', async () => {
    const res = await searchGet(getReq('http://localhost:3000/api/search'));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe('VALIDATION_ERROR');
  });
});
