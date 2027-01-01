import { SettingsView } from '@/components/settings/SettingsView';
import { getAvailableAiProviders, isSupabaseConfigured } from '@/lib/env';
import { DEFAULT_LOCALE, normalizeLocale } from '@/lib/i18n/config';
import { createClient } from '@/lib/supabase/server';
import {
  DEFAULT_THEME_PREFS,
  type AiProvider,
  type ThemePrefs,
  type UserSettingsResponse,
} from '@/types/domain';

interface UserSettingsRow {
  locale: string;
  theme_prefs: Partial<ThemePrefs> | null;
  ai_provider: AiProvider;
  ai_model: string;
  custom_base_url: string | null;
}

export default async function SettingsPage() {
  const supabaseConfigured = isSupabaseConfigured();
  const availableProviders = getAvailableAiProviders();

  let row: UserSettingsRow | null = null;
  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from('user_settings')
          .select('locale, theme_prefs, ai_provider, ai_model, custom_base_url')
          .eq('user_id', user.id)
          .maybeSingle<UserSettingsRow>();
        row = data ?? null;
      }
    } catch {
      row = null;
    }
  }

  const initialSettings: UserSettingsResponse = {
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

  return (
    <SettingsView
      initialSettings={initialSettings}
      supabaseConfigured={supabaseConfigured}
    />
  );
}
