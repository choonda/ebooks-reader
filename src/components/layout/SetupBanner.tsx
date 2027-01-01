'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { EnvReadiness } from '@/types/domain';

interface SetupBannerProps {
  readiness: EnvReadiness;
}

export function SetupBanner({ readiness }: SetupBannerProps) {
  const t = useTranslations('setupBanner');
  const [dismissed, setDismissed] = React.useState(false);

  const isFullyConfigured =
    readiness.supabase && readiness.gemini && readiness.allowlist;

  if (isFullyConfigured || dismissed) {
    return null;
  }

  const items = [
    {
      key: 'supabase',
      label: t('supabaseStatus'),
      ready: readiness.supabase,
    },
    {
      key: 'gemini',
      label: t('geminiStatus'),
      ready: readiness.gemini,
    },
    {
      key: 'allowlist',
      label: t('allowlistStatus'),
      ready: readiness.allowlist,
    },
  ];

  return (
    <section
      aria-label={t('title')}
      className="mb-6 rounded-xl border border-[var(--hl-amber-border)]/40 bg-[var(--bg-surface)] p-4 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--badge-indexing-bg)] text-[var(--badge-indexing-fg)]">
            <AlertTriangle className="size-4" />
          </div>
          <div className="space-y-2">
            <div>
              <h2 className="font-serif text-base font-semibold text-[var(--ink-primary)]">
                {t('title')}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {t('subtitle')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {items.map((item) => (
                <Badge
                  key={item.key}
                  variant={item.ready ? 'ready' : 'indexing'}
                  className="max-w-full flex-wrap whitespace-normal"
                >
                  {item.ready ? (
                    <CheckCircle2 className="size-3" />
                  ) : (
                    <AlertTriangle className="size-3" />
                  )}
                  <span>{item.label}</span>
                  <span className="opacity-80">
                    · {item.ready ? t('configured') : t('missing')}
                  </span>
                </Badge>
              ))}
            </div>

            <ol className="space-y-1 pt-1 text-xs text-[var(--ink-secondary)]">
              <li>{t('stepCopy')}</li>
              <li>{t('stepSql')}</li>
              <li>{t('stepRestart')}</li>
            </ol>

            <div className="pt-1">
              <a
                href="/api/health"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
              >
                <span>{t('checkHealth')}</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t('dismiss')}
          className="cursor-pointer rounded-md p-1 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)]"
        >
          <X className="size-4" />
        </button>
      </div>
    </section>
  );
}
