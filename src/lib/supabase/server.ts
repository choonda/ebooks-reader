import { cache } from 'react';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies, headers } from 'next/headers';
import { AppError } from '@/lib/api/errors';
import { getSupabasePublicConfig } from '@/lib/env';
import { assertEmailAllowed } from '@/lib/security/allowlist';
import {
  VERIFIED_USER_EMAIL_HEADER,
  VERIFIED_USER_ID_HEADER,
} from '@/lib/supabase/middleware';

export interface ServerUserSummary {
  id: string;
  email: string | null;
}

export async function createClient(): Promise<SupabaseClient> {
  const config = getSupabasePublicConfig();
  if (!config) {
    throw new AppError(
      'SERVICE_UNCONFIGURED',
      'Supabase environment variables are not configured.',
      503
    );
  }

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate response cookies directly; middleware refreshes them.
        }
      },
    },
  });
}

/**
 * Per-request memoized user identity for Server Components (layouts & pages).
 * Reuses the identity already verified by middleware to avoid duplicate Supabase Auth
 * round-trips on every navigation; falls back to `supabase.auth.getUser()` if unavailable.
 */
export const getServerUser = cache(async (): Promise<ServerUserSummary | null> => {
  try {
    const headerStore = await headers();
    const verifiedId = headerStore.get(VERIFIED_USER_ID_HEADER);
    if (verifiedId) {
      return {
        id: verifiedId,
        email: headerStore.get(VERIFIED_USER_EMAIL_HEADER) || null,
      };
    }
  } catch {
    // Fallback when invoked outside a Next.js request context.
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user ? { id: user.id, email: user.email ?? null } : null;
  } catch {
    return null;
  }
});

export async function requireAuthenticatedContext(): Promise<{
  supabase: SupabaseClient;
  user: User;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AppError('UNAUTHORIZED', 'Authentication is required.', 401);
  }

  assertEmailAllowed(user.email);

  return { supabase, user };
}
