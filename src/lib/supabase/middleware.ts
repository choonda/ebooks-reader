import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { buildErrorEnvelope } from '@/lib/api/errors';
import { getSupabasePublicConfig } from '@/lib/env';
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n/config';
import { isEmailAllowed } from '@/lib/security/allowlist';

const PROTECTED_PAGE_PREFIXES = [
  '/library',
  '/discover',
  '/notes',
  '/chat',
  '/stats',
  '/settings',
  '/read',
];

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

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  const config = getSupabasePublicConfig();
  if (!config) {
    // Allow unconfigured local setup mode so the Warm Editorial UI & SetupBanner render cleanly.
    return attachDefaultLocaleCookie(request, response);
  }

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user && !isEmailAllowed(user.email)) {
    await supabase.auth.signOut();

    if (pathname.startsWith('/api/') && pathname !== '/api/health') {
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

  return attachDefaultLocaleCookie(request, response);
}
