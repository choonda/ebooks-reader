'use client';

import * as React from 'react';
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { DiscoverDigest, Locale } from '@/types/domain';

interface DailyDigestCardProps {
  supabaseConfigured: boolean;
}

export function DailyDigestCard({ supabaseConfigured }: DailyDigestCardProps) {
  const t = useTranslations('discover.digest');
  const locale = useLocale() as Locale;

  const [digest, setDigest] = React.useState<DiscoverDigest | null>(null);
  const [isCheckingCache, setIsCheckingCache] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!supabaseConfigured) return;
    let cancelled = false;

    const loadCached = async () => {
      setIsCheckingCache(true);
      try {
        const res = await fetch(
          `/api/discover/digest?locale=${encodeURIComponent(locale)}`
        );
        if (!res.ok) return;
        const payload = await res.json();
        if (!cancelled) {
          setDigest(payload.digest ?? null);
        }
      } catch {
        // Non-fatal cache check failure
      } finally {
        if (!cancelled) setIsCheckingCache(false);
      }
    };

    void loadCached();
    return () => {
      cancelled = true;
    };
  }, [locale, supabaseConfigured]);

  const handleGenerate = async (force: boolean) => {
    if (!supabaseConfigured) return;
    setErrorMessage(null);
    setIsGenerating(true);

    try {
      const res = await fetch('/api/discover/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale, force }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to generate digest.');
      }
      setDigest(payload.digest ?? null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to generate digest.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Card className="border-[var(--accent-primary)]/25 bg-[var(--bg-elevated)]">
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="size-4 text-[var(--accent-primary)]" />
              <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
                {t('title')}
              </h2>
              {digest && (
                <Badge variant="secondary" className="text-[11px]">
                  {t('cachedMeta', {
                    date: digest.digestDate,
                    count: digest.sourceCount,
                  })}
                </Badge>
              )}
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">{t('subtitle')}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {digest ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!supabaseConfigured || isGenerating}
                onClick={() => void handleGenerate(true)}
              >
                {isGenerating ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="size-3.5" />
                )}
                <span>{isGenerating ? t('generating') : t('regenerate')}</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={!supabaseConfigured || isGenerating || isCheckingCache}
                onClick={() => void handleGenerate(false)}
              >
                {isGenerating ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                <span>{isGenerating ? t('generating') : t('generateButton')}</span>
              </Button>
            )}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3 py-2 text-xs text-[var(--badge-failed-fg)]"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {digest && (
          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-sm leading-relaxed text-[var(--ink-primary)]">
              {digest.summaryMarkdown}
            </p>

            {digest.highlights.length > 0 && (
              <ul className="grid gap-2.5 md:grid-cols-2">
                {digest.highlights.map((item) => (
                  <li
                    key={item.url}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3 transition-colors hover:border-[var(--accent-primary)]/40"
                  >
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start justify-between gap-2 text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-primary)]"
                    >
                      <span className="leading-snug">{item.title}</span>
                      <ExternalLink className="mt-0.5 size-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" />
                    </a>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.takeaway}
                    </p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {item.sourceName}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px] uppercase">
                        {item.language}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
