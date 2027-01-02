import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetUser = vi.fn();
const mockSignOut = vi.fn();

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
  })),
}));

import { updateSession } from '@/lib/supabase/middleware';

describe('Supabase Auth Middleware Guard (TC-AUTH-01, TC-AUTH-02)', () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const prevAllow = process.env.ALLOWED_EMAILS;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://demo.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-valid';
    process.env.ALLOWED_EMAILS = 'owner@example.com';
  });

  afterEach(() => {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevKey;
    if (prevAllow === undefined) delete process.env.ALLOWED_EMAILS;
    else process.env.ALLOWED_EMAILS = prevAllow;
  });

  it('TC-AUTH-01: redirects unauthenticated GET /library to /login', async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null } });
    const req = new NextRequest('http://localhost:3000/library');
    const res = await updateSession(req);

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/login?next=%2Flibrary');
  });

  it('TC-AUTH-02: signs out and rejects non-allowlisted user with 403 on /api/* and redirect on pages', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: 'u-bad', email: 'intruder@example.com' } },
    });
    const apiRes = await updateSession(
      new NextRequest('http://localhost:3000/api/books')
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(apiRes.status).toBe(403);
    expect((await apiRes.json()).error.code).toBe('FORBIDDEN');

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: 'u-bad', email: 'intruder@example.com' } },
    });
    const pageRes = await updateSession(
      new NextRequest('http://localhost:3000/library')
    );
    expect(pageRes.status).toBe(307);
    expect(pageRes.headers.get('location')).toContain('/login?error=forbidden');
  });

  it('redirects authenticated allowlisted user from /login to /library', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: 'u-ok', email: 'owner@example.com' } },
    });
    const res = await updateSession(new NextRequest('http://localhost:3000/login'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toContain('/library');
  });

  it('allows unconfigured local preview mode cleanly and sets default zh locale cookie', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    const res = await updateSession(new NextRequest('http://localhost:3000/library'));
    expect(res.status).toBe(200);
    expect(res.cookies.get('ebooks_locale')?.value).toBe('zh');
  });

  it('skips duplicate middleware auth lookup for /api/* in public mode and strips spoofed headers', async () => {
    delete process.env.ALLOWED_EMAILS;

    const req = new NextRequest('http://localhost:3000/api/books', {
      headers: {
        'x-booki-user-id': 'spoofed-id',
        'x-booki-user-email': 'spoofed@example.com',
      },
    });
    const res = await updateSession(req);

    expect(res.status).toBe(200);
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it('skips auth lookup on public fast paths (/api/health and /privacy)', async () => {
    const healthRes = await updateSession(
      new NextRequest('http://localhost:3000/api/health')
    );
    const privacyRes = await updateSession(
      new NextRequest('http://localhost:3000/privacy')
    );

    expect(healthRes.status).toBe(200);
    expect(privacyRes.status).toBe(200);
    expect(mockGetUser).not.toHaveBeenCalled();
  });
});
