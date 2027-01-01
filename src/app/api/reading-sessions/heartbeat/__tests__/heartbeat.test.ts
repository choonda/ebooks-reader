import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const sessionStore = new Map<string, number>();

const mockRpc = vi.fn(
  async (
    fnName: string,
    args: { p_book_id: string; p_session_date: string; p_delta_seconds: number }
  ) => {
    expect(fnName).toBe('increment_reading_session');
    const key = `${args.p_book_id}:${args.p_session_date}`;
    const next = (sessionStore.get(key) ?? 0) + args.p_delta_seconds;
    sessionStore.set(key, next);
    return { data: next, error: null };
  }
);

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

import { POST as heartbeatPost } from '@/app/api/reading-sessions/heartbeat/route';

function makeReq(body: unknown): NextRequest {
  return new Request('http://localhost:3000/api/reading-sessions/heartbeat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe('POST /api/reading-sessions/heartbeat (TC-STAT-01)', () => {
  const bookId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    sessionStore.clear();
    mockRpc.mockClear();
  });

  it('atomically sums two 30s heartbeats for the same book & date to 60s without duplicate rows', async () => {
    const res1 = await heartbeatPost(
      makeReq({ bookId, sessionDate: '2027-01-01', deltaSeconds: 30 })
    );
    expect(res1.status).toBe(200);
    expect(await res1.json()).toEqual({ durationSeconds: 30 });

    const res2 = await heartbeatPost(
      makeReq({ bookId, sessionDate: '2027-01-01', deltaSeconds: 30 })
    );
    expect(res2.status).toBe(200);
    expect(await res2.json()).toEqual({ durationSeconds: 60 });

    expect(sessionStore.size).toBe(1);
    expect(sessionStore.get(`${bookId}:2027-01-01`)).toBe(60);
  });

  it('rejects out-of-range deltaSeconds or invalid sessionDate with 400 VALIDATION_ERROR', async () => {
    const badDelta = await heartbeatPost(
      makeReq({ bookId, sessionDate: '2027-01-01', deltaSeconds: 300 })
    );
    expect(badDelta.status).toBe(400);
    expect((await badDelta.json()).error.code).toBe('VALIDATION_ERROR');

    const badDate = await heartbeatPost(
      makeReq({ bookId, sessionDate: '01/01/2027', deltaSeconds: 30 })
    );
    expect(badDate.status).toBe(400);
    expect((await badDate.json()).error.code).toBe('VALIDATION_ERROR');
  });
});
