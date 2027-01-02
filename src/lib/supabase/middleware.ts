import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { buildErrorEnvelope } from '@/lib/api/errors';
import { getSupabasePublicConfig, isAllowlistConfigured } from '@/lib/env';
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n/config';
import { isEmailAllowed } from '@/lib/security/allowlist';

export const VERIFIED_USER_ID_HEADER = 'x-booki-user-id';
export const VERIFIED_USER_EMAIL_HEADER = 'x-booki-user-email';

const PROTECTED_PAGE_PREFIXES = [
  '/library',
  '/discover',
  '/notes',
  '/chat',
  '/stats',
  '/settings',
  '/read',
];

const PUBLIC_FAST_PATHS = new Set(['/api/health', '/privacy']);

function isProtectedPage(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function attachDefaultLocaleCookie(request: NextRequest, response: NextResponse): NextResponse {
  const current = request.cookies.get(LOCALE_COOKIE)?.value;
  if (!current || normalizeLocale(current) !== current) {
    response.cookies.set(LOCALE_COOKIE, DEFAULT_LOCALE, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    });
  }
  return response;
}

function buildForwardResponse(
  requestHeaders: Headers,
  refreshedCookies: Array<{ name: string; value: string; options: CookieOptions }>
): NextResponse {
  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  for (const { name, value, options } of refreshedCookies) {
    res.cookies.set(name, value, options);
  }
  return res;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const pathname = request.nextUrl.pathname;

  // Always strip internal auth headers from incoming client requests to prevent spoofing.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(VERIFIED_USER_ID_HEADER);
  requestHeaders.delete(VERIFIED_USER_EMAIL_HEADER);

  if (PUBLIC_FAST_PATHS.has(pathname)) {
    return attachDefaultLocaleCookie(
      request,
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  const config = getSupabasePublicConfig();
  if (!config) {
    // Allow unconfigured local setup mode so the Warm Editorial UI & SetupBanner render cleanly.
    return attachDefaultLocaleCookie(
      request,
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  // Every /api/* handler already verifies auth via requireAuthenticatedContext().
  // In public mode (no ALLOWED_EMAILS allowlist), skip the duplicate middleware auth round-trip.
  if (pathname.startsWith('/api/') && !isAllowlistConfigured()) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  let refreshedCookies: Array<{ name: string; value: string; options: CookieOptions }> = [];

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        refreshedCookies = cookiesToSet;
        requestHeaders.set('cookie', request.cookies.toString());
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();

    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        buildErrorEnvelope(
          'FORBIDDEN',
          'This email address is not on the ALLOWED_EMAILS allowlist.'
        ),
        { status: 403 }
      );
    }

    const forbiddenUrl = request.nextUrl.clone();
    forbiddenUrl.pathname = '/login';
    forbiddenUrl.searchParams.set('error', 'forbidden');
    return attachDefaultLocaleCookie(request, NextResponse.redirect(forbiddenUrl));
  }

  if (!user && isProtectedPage(pathname)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return attachDefaultLocaleCookie(request, NextResponse.redirect(loginUrl));
  }

  if (user && pathname === '/login') {
    const libraryUrl = request.nextUrl.clone();
    libraryUrl.pathname = '/library';
    libraryUrl.search = '';
    return attachDefaultLocaleCookie(request, NextResponse.redirect(libraryUrl));
  }

  if (user) {
    requestHeaders.set(VERIFIED_USER_ID_HEADER, user.id);
    if (user.email) {
      requestHeaders.set(VERIFIED_USER_EMAIL_HEADER, user.email);
    }
  }

  const response = buildForwardResponse(requestHeaders, refreshedCookies);
  return attachDefaultLocaleCookie(request, response);
}
