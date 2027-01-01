import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { updateSettingsSchema } from '@/lib/api/schemas';
import { getAvailableAiProviders } from '@/lib/env';
import { DEFAULT_LOCALE, LOCALE_COOKIE, normalizeLocale } from '@/lib/i18n/config';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import {
  DEFAULT_THEME_PREFS,
  type AiProvider,
  type ThemePrefs,
  type UserSettingsResponse,
} from '@/types/domain';

interface UserSettingsRow {
  user_id: string;
  locale: string;
  theme_prefs: Partial<ThemePrefs> | null;
  ai_provider: AiProvider;
  ai_model: string;
  custom_base_url: string | null;
}

function toSettingsResponse(row: UserSettingsRow | null): UserSettingsResponse {
  const availableProviders = getAvailableAiProviders();

  return {
    locale: normalizeLocale(row?.locale ?? DEFAULT_LOCALE),
    themePrefs: {
      ...DEFAULT_THEME_PREFS,
      ...(row?.theme_prefs ?? {}),
    },
    aiProvider: row?.ai_provider ?? 'gemini',
    aiModel:
      !row?.ai_model || row.ai_model === 'gemini-2.5-flash'
        ? 'gemini-3.5-flash-lite'
        : row.ai_model,
    customBaseUrl: row?.custom_base_url ?? null,
    availableProviders,
  };
}

export async function GET() {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    const { data, error } = await supabase
      .from('user_settings')
      .select('user_id, locale, theme_prefs, ai_provider, ai_model, custom_base_url')
      .eq('user_id', user.id)
      .maybeSingle<UserSettingsRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json(toSettingsResponse(data), { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = updateSettingsSchema.parse(rawBody);

    const { data: existing, error: fetchError } = await supabase
      .from('user_settings')
      .select('user_id, locale, theme_prefs, ai_provider, ai_model, custom_base_url')
      .eq('user_id', user.id)
      .maybeSingle<UserSettingsRow>();

    if (fetchError) {
      throw new AppError('INTERNAL_ERROR', fetchError.message, 500);
    }

    const mergedThemePrefs: ThemePrefs = {
      ...DEFAULT_THEME_PREFS,
      ...(existing?.theme_prefs ?? {}),
      ...(input.themePrefs ?? {}),
    };

    const nextRow = {
      user_id: user.id,
      locale: input.locale ?? normalizeLocale(existing?.locale ?? DEFAULT_LOCALE),
      theme_prefs: mergedThemePrefs,
      ai_provider: input.aiProvider ?? existing?.ai_provider ?? 'gemini',
      ai_model: input.aiModel ?? existing?.ai_model ?? 'gemini-3.5-flash-lite',
      custom_base_url:
        input.customBaseUrl !== undefined
          ? input.customBaseUrl
          : (existing?.custom_base_url ?? null),
    };

    const { data: updated, error: upsertError } = await supabase
      .from('user_settings')
      .upsert(nextRow, { onConflict: 'user_id' })
      .select('user_id, locale, theme_prefs, ai_provider, ai_model, custom_base_url')
      .single<UserSettingsRow>();

    if (upsertError) {
      throw new AppError('INTERNAL_ERROR', upsertError.message, 500);
    }

    const response = NextResponse.json(toSettingsResponse(updated), { status: 200 });
    if (input.locale) {
      response.cookies.set(LOCALE_COOKIE, input.locale, {
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
        sameSite: 'lax',
      });
    }

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
