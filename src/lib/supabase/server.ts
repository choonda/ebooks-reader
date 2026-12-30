import { createServerClient, type CookieOptions } from '@supabase/ssr';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { AppError } from '@/lib/api/errors';
import { getSupabasePublicConfig } from '@/lib/env';
import { assertEmailAllowed } from '@/lib/security/allowlist';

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
