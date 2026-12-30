import type { Locale } from '@/types/domain';

export const LOCALES: readonly Locale[] = ['zh', 'en'] as const;

export const DEFAULT_LOCALE: Locale = 'zh';

export const LOCALE_COOKIE = 'ebooks_locale';

export function normalizeLocale(value?: string | null): Locale {
  if (!value) {
    return DEFAULT_LOCALE;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'en' || normalized.startsWith('en-')) {
    return 'en';
  }
  if (normalized === 'zh' || normalized.startsWith('zh-')) {
    return 'zh';
  }
  return DEFAULT_LOCALE;
}
