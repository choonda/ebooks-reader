'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from '@/components/providers/ThemeProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DEFAULT_CHAT_MODELS,
  SUGGESTED_MODELS_BY_PROVIDER,
} from '@/lib/ai/provider';
import { LOCALE_COOKIE } from '@/lib/i18n/config';
import type {
  AiProvider,
  FontFamily,
  LayoutMode,
  Locale,
  ThemeMode,
  ThemePrefs,
  UserSettingsResponse,
} from '@/types/domain';

interface SettingsViewProps {
  initialSettings: UserSettingsResponse;
  supabaseConfigured: boolean;
}

const PROVIDERS: Array<{ id: AiProvider; label: string }> = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'openrouter', label: 'OpenRouter' },
];

export function SettingsView({
  initialSettings,
  supabaseConfigured,
}: SettingsViewProps) {
  const t = useTranslations('settings');
  const tTheme = useTranslations('theme');
  const tReader = useTranslations('reader');
  const router = useRouter();
  const { setTheme } = useTheme();

  const [locale, setLocale] = React.useState<Locale>(initialSettings.locale);
  const [themePrefs, setThemePrefs] = React.useState<ThemePrefs>(
    initialSettings.themePrefs
  );
  const [aiProvider, setAiProvider] = React.useState<AiProvider>(
    initialSettings.aiProvider
  );
  const [aiModel, setAiModel] = React.useState<string>(initialSettings.aiModel);
  const [customBaseUrl, setCustomBaseUrl] = React.useState<string>(
    initialSettings.customBaseUrl ?? ''
  );

  const [isSaving, setIsSaving] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const availableSet = React.useMemo(
    () => new Set(initialSettings.availableProviders),
    [initialSettings.availableProviders]
  );

  const handleSelectProvider = (provider: AiProvider) => {
    setAiProvider(provider);
    setAiModel(DEFAULT_CHAT_MODELS[provider]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSavedNotice(false);

    // Apply locale + theme immediately on client
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    setTheme(themePrefs.theme);

    if (!supabaseConfigured) {
      setErrorMessage(t('unconfiguredHint'));
      router.refresh();
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          themePrefs,
          aiProvider,
          aiModel: aiModel.trim() || DEFAULT_CHAT_MODELS[aiProvider],
          customBaseUrl: customBaseUrl.trim() || null,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to save settings.');
      }

      setSavedNotice(true);
      router.refresh();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to save settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const suggestedModels = SUGGESTED_MODELS_BY_PROVIDER[aiProvider];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t('title')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
          {t('subtitle')}
        </p>
      </div>

      {/* Section 1: Locale & Reader Defaults */}
      <Card>
        <CardHeader>
          <CardTitle>{t('sectionLocaleTheme')}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pref-locale">{t('localeLabel')}</Label>
            <select
              id="pref-locale"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="flex h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
            >
              <option value="zh">简体中文（默认）</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pref-theme">{t('defaultThemeLabel')}</Label>
            <select
              id="pref-theme"
              value={themePrefs.theme}
              onChange={(e) =>
                setThemePrefs((prev) => ({
                  ...prev,
                  theme: e.target.value as ThemeMode,
                }))
              }
              className="flex h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
            >
              <option value="light">{tTheme('light')}</option>
              <option value="sepia">{tTheme('sepia')}</option>
              <option value="dark">{tTheme('dark')}</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pref-font">{t('fontFamilyLabel')}</Label>
            <select
              id="pref-font"
              value={themePrefs.fontFamily}
              onChange={(e) =>
                setThemePrefs((prev) => ({
                  ...prev,
                  fontFamily: e.target.value as FontFamily,
                }))
              }
              className="flex h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
            >
              <option value="serif">{tReader('fontSerif')}</option>
              <option value="sans">{tReader('fontSans')}</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pref-layout">{t('layoutModeLabel')}</Label>
            <select
              id="pref-layout"
              value={themePrefs.layoutMode}
              onChange={(e) =>
                setThemePrefs((prev) => ({
                  ...prev,
                  layoutMode: e.target.value as LayoutMode,
                }))
              }
              className="flex h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
            >
              <option value="pure">{tReader('layoutPure')}</option>
              <option value="two-panel">{tReader('layoutTwoPanel')}</option>
              <option value="three-panel">{tReader('layoutThreePanel')}</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pref-font-size">
              {t('fontSizeLabel')} ({themePrefs.fontSize}px)
            </Label>
            <input
              id="pref-font-size"
              type="range"
              min={12}
              max={28}
              value={themePrefs.fontSize}
              onChange={(e) =>
                setThemePrefs((prev) => ({
                  ...prev,
                  fontSize: Number(e.target.value),
                }))
              }
              className="w-full accent-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <Label htmlFor="pref-pdf-tint" className="cursor-pointer">
              {t('pdfTintLabel')}
            </Label>
            <input
              id="pref-pdf-tint"
              type="checkbox"
              checked={themePrefs.pdfTintEnabled}
              onChange={(e) =>
                setThemePrefs((prev) => ({
                  ...prev,
                  pdfTintEnabled: e.target.checked,
                }))
              }
              className="size-4 accent-[var(--accent-primary)]"
            />
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Multi-Provider AI Chat Model */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-[var(--accent-primary)]" />
            <span>{t('sectionAi')}</span>
          </CardTitle>
          <CardDescription>{t('embeddingNote')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>{t('providerLabel')}</Label>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {PROVIDERS.map(({ id, label }) => {
                const selected = aiProvider === id;
                const configured = availableSet.has(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectProvider(id)}
                    className={`flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-xs'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40'
                    }`}
                  >
                    <span className="text-sm font-semibold text-[var(--ink-primary)]">
                      {label}
                    </span>
                    <Badge variant={configured ? 'ready' : 'none'} className="text-[10px]">
                      {configured ? t('providerReady') : t('providerMissing')}
                    </Badge>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="pref-ai-model">{t('modelLabel')}</Label>
              <Input
                id="pref-ai-model"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder={DEFAULT_CHAT_MODELS[aiProvider]}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {suggestedModels.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAiModel(m)}
                    className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] text-[var(--ink-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--ink-primary)]"
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pref-base-url">{t('customBaseUrlLabel')}</Label>
              <Input
                id="pref-base-url"
                type="url"
                value={customBaseUrl}
                onChange={(e) => setCustomBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-failed-fg)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {savedNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-ready-fg)]/20 bg-[var(--badge-ready-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-ready-fg)]"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{t('savedToast')}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={isSaving}>
          {isSaving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          <span>{isSaving ? t('saving') : t('saveButton')}</span>
        </Button>
      </div>
    </form>
  );
}
