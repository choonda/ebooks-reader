import { describe, expect, it, vi } from 'vitest';
import { aggregateReadingStats } from '@/lib/stats/aggregate';

const mockSupabase = {
  from: vi.fn((table: string) => {
    if (table === 'reading_sessions') {
      return {
        select: vi.fn(async () => ({
          data: [
            { session_date: '2027-01-01', duration_seconds: 1800 },
            { session_date: '2027-01-01', duration_seconds: 600 },
            { session_date: '2026-12-28', duration_seconds: 3600 },
            { session_date: '2026-12-10', duration_seconds: 1200 },
          ],
          error: null,
        })),
      };
    }
    if (table === 'books') {
      return {
        select: vi.fn(async () => ({
          data: [
            {
              id: 'b1',
              title: 'Deep Work',
              author: 'Cal Newport',
              status: 'reading',
              progress_pct: 0.45,
              format: 'epub',
              last_read_at: '2027-01-01T08:00:00Z',
            },
            {
              id: 'b2',
              title: '置身事内',
              author: '兰小欢',
              status: 'finished',
              progress_pct: 1,
              format: 'pdf',
              last_read_at: '2026-12-20T08:00:00Z',
            },
            {
              id: 'b3',
              title: 'Thinking, Fast and Slow',
              author: 'Daniel Kahneman',
              status: 'want',
              progress_pct: 0,
              format: 'epub',
              last_read_at: null,
            },
          ],
          error: null,
        })),
      };
    }
    if (table === 'highlights') {
      return {
        select: vi.fn(async () => ({ count: 42, error: null })),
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

import { GET as statsGet } from '@/app/api/stats/route';

describe('Reading analytics & 365-day heatmap (TC-STAT-02)', () => {
  it('accurately aggregates KPI windows, bookshelf status counts, and 365-day heatmap', () => {
    const stats = aggregateReadingStats({
      referenceDate: new Date('2027-01-01T12:00:00Z'),
      sessions: [
        { session_date: '2027-01-01', duration_seconds: 1800 },
        { session_date: '2027-01-01', duration_seconds: 600 },
        { session_date: '2026-12-28', duration_seconds: 3600 },
        { session_date: '2026-12-10', duration_seconds: 1200 },
        { session_date: '2025-11-01', duration_seconds: 500 },
      ],
      books: [
        {
          id: 'b1',
          title: 'Deep Work',
          author: 'Cal Newport',
          status: 'reading',
          progress_pct: 0.45,
          format: 'epub',
          last_read_at: '2027-01-01T08:00:00Z',
        },
        {
          id: 'b2',
          title: '置身事内',
          author: '兰小欢',
          status: 'finished',
          progress_pct: 1,
          format: 'pdf',
          last_read_at: '2026-12-20T08:00:00Z',
        },
        {
          id: 'b3',
          title: 'Want Book',
          author: 'Author',
          status: 'want',
          progress_pct: 0,
          format: 'epub',
          last_read_at: null,
        },
      ],
      highlightCount: 89,
    });

    expect(stats.todaySeconds).toBe(2400);
    expect(stats.weekSeconds).toBe(6000);
    expect(stats.monthSeconds).toBe(7200);
    expect(stats.totalSeconds).toBe(7700);
    expect(stats.statusCounts).toEqual({ want: 1, reading: 1, finished: 1 });
    expect(stats.highlightCount).toBe(89);
    expect(stats.activeBooks).toHaveLength(1);
    expect(stats.heatmap).toHaveLength(365);
    expect(stats.heatmap[364]).toEqual({ date: '2027-01-01', seconds: 2400 });
  });

  it('GET /api/stats returns 200 with statusCounts, highlightCount, and 365-day heatmap', async () => {
    const res = await statsGet();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.statusCounts).toEqual({ want: 1, reading: 1, finished: 1 });
    expect(body.highlightCount).toBe(42);
    expect(body.heatmap).toHaveLength(365);
    expect(body.totalSeconds).toBe(7200);
  });
});
