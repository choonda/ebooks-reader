'use client';

import * as React from 'react';
import { Languages, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LOCALE_COOKIE } from '@/lib/i18n/config';
import type { Locale } from '@/types/domain';

export function LocaleToggle({ className }: { className?: string }) {
  const locale = useLocale() as Locale;
  const t = useTranslations('locale');
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();

  const nextLocale: Locale = locale === 'zh' ? 'en' : 'zh';

  const handleToggle = () => {
    document.cookie = `${LOCALE_COOKIE}=${nextLocale}; path=/; max-age=31536000; samesite=lax`;

    // Best-effort sync to user_settings when authenticated; safe no-op otherwise.
    void fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locale: nextLocale }),
    }).catch(() => {});

    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleToggle}
      disabled={isPending}
      aria-label={t('ariaLabel')}
      className={className}
    >
      {isPending ? (
        <Loader2 className="size-3.5 animate-spin text-[var(--accent-primary)]" />
      ) : (
        <Languages className="size-3.5 text-[var(--accent-primary)]" />
      )}
      <span>{locale === 'zh' ? t('switchToEn') : t('switchToZh')}</span>
    </Button>
  );
}
