import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const mockHighlightInsert = vi.fn();
const mockHighlightTagInsert = vi.fn();
const mockHighlightSelectSingle = vi.fn();
const mockTagInsert = vi.fn();

const mockSupabase = {
  from: vi.fn((table: string) => {
    if (table === 'highlights') {
      return {
        insert: mockHighlightInsert,
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: mockHighlightSelectSingle,
          })),
        })),
      };
    }
    if (table === 'highlight_tags') {
      return {
        insert: mockHighlightTagInsert,
      };
    }
    if (table === 'tags') {
      return {
        insert: mockTagInsert,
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

import { POST as createHighlightPost } from '@/app/api/highlights/route';
import { POST as createTagPost } from '@/app/api/tags/route';

function postReq(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe('Highlights & Tags CRUD API (TC-NOTE-01)', () => {
  const bookId = '22222222-2222-4222-8222-222222222222';
  const tagId = '33333333-3333-4333-8333-333333333333';
  const highlightId = '44444444-4444-4444-8444-444444444444';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('persists highlight with amber color and highlight_tags links, returning 201', async () => {
    mockHighlightInsert.mockReturnValueOnce({
      select: vi.fn(() => ({
        single: vi.fn(async () => ({ data: { id: highlightId }, error: null })),
      })),
    });

    mockHighlightTagInsert.mockResolvedValueOnce({ error: null });

    mockHighlightSelectSingle.mockResolvedValueOnce({
      data: {
        id: highlightId,
        book_id: bookId,
        color: 'amber',
        quote_text: '深度工作需要刻意练习。',
        note_text: '核心观点',
        chapter_title: '第一章',
        locator: {
          type: 'epub',
          cfi: 'epubcfi(/6/8!/4/2/1:0)',
          page: null,
          chapterTitle: '第一章',
        },
        progress_pct: 0.25,
        created_at: '2027-01-01T00:00:00Z',
        books: { title: '深度工作' },
        highlight_tags: [
          {
            tag_id: tagId,
            tags: { id: tagId, name: '核心', color: 'stone' },
          },
        ],
      },
      error: null,
    });

    const res = await createHighlightPost(
      postReq('http://localhost:3000/api/highlights', {
        bookId,
        color: 'amber',
        quoteText: '深度工作需要刻意练习。',
        noteText: '核心观点',
        chapterTitle: '第一章',
        locator: {
          type: 'epub',
          cfi: 'epubcfi(/6/8!/4/2/1:0)',
          chapterTitle: '第一章',
        },
        progressPct: 0.25,
        tagIds: [tagId],
      })
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe(highlightId);
    expect(body.color).toBe('amber');
    expect(body.bookTitle).toBe('深度工作');
    expect(body.tags).toEqual([{ id: tagId, name: '核心', color: 'stone' }]);
    expect(mockHighlightTagInsert).toHaveBeenCalledWith([
      {
        highlight_id: highlightId,
        tag_id: tagId,
        user_id: '11111111-1111-4111-8111-111111111111',
      },
    ]);
  });

  it('returns 409 CONFLICT when creating a duplicate tag name', async () => {
    mockTagInsert.mockReturnValueOnce({
      select: vi.fn(() => ({
        single: vi.fn(async () => ({
          data: null,
          error: { code: '23505', message: 'duplicate key value' },
        })),
      })),
    });

    const res = await createTagPost(
      postReq('http://localhost:3000/api/tags', { name: '核心' })
    );

    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe('CONFLICT');
  });
});
