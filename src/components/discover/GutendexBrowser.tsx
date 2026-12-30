'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  Search,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { DiscoverItem } from '@/types/domain';

interface GutendexBrowserProps {
  supabaseConfigured: boolean;
}

export function GutendexBrowser({ supabaseConfigured }: GutendexBrowserProps) {
  const t = useTranslations('discover');

  const [query, setQuery] = React.useState('');
  const [languages, setLanguages] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [count, setCount] = React.useState(0);
  const [nextPage, setNextPage] = React.useState<number | null>(null);
  const [items, setItems] = React.useState<DiscoverItem[]>([]);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [importingUrl, setImportingUrl] = React.useState<string | null>(null);
  const [importedUrls, setImportedUrls] = React.useState<Record<string, boolean>>({});

  const runSearch = React.useCallback(
    async (targetPage: number, q: string, lang: string) => {
      if (!supabaseConfigured) {
        setErrorMessage(t('unconfiguredHint'));
        return;
      }

      setErrorMessage(null);
      setIsLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('page', String(targetPage));
        if (q.trim()) params.set('q', q.trim());
        if (lang.trim()) params.set('languages', lang.trim());

        const res = await fetch(`/api/discover/gutendex?${params.toString()}`);
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error?.message ?? 'Failed to search Gutendex.');
        }

        setItems(Array.isArray(payload.items) ? payload.items : []);
        setCount(Number(payload.count ?? 0));
        setNextPage(payload.nextPage ?? null);
        setPage(targetPage);
        setHasLoaded(true);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to search Gutendex.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [supabaseConfigured, t]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(1, query, languages);
  };

  const handleImport = async (item: DiscoverItem) => {
    setErrorMessage(null);
    setImportingUrl(item.downloadUrl);

    try {
      const res = await fetch('/api/discover/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'gutendex',
          sourceExternalId: item.sourceExternalId ?? null,
          title: item.title,
          author: item.author,
          description: item.description ?? null,
          coverUrl: item.coverUrl ?? null,
          downloadUrl: item.downloadUrl,
          format: item.format,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to import book.');
      }

      setImportedUrls((prev) => ({ ...prev, [item.downloadUrl]: true }));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to import book.'
      );
    } finally {
      setImportingUrl(null);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
          />
        </div>

        <select
          aria-label={t('languageAll')}
          value={languages}
          onChange={(e) => setLanguages(e.target.value)}
          className="h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
        >
          <option value="">{t('languageAll')}</option>
          <option value="en">English (en)</option>
          <option value="zh">中文 (zh)</option>
          <option value="fr">Français (fr)</option>
          <option value="de">Deutsch (de)</option>
          <option value="ja">日本語 (ja)</option>
        </select>

        <Button type="submit" disabled={isLoading}>
          {isLoading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}
          <span>{isLoading ? t('searching') : t('searchButton')}</span>
        </Button>
      </form>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-failed-fg)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {hasLoaded && !isLoading && items.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
            {t('emptyResults')}
          </CardContent>
        </Card>
      )}

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
            <span>{t('pageLabel', { page, count })}</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => void runSearch(page - 1, query, languages)}
              >
                {t('prevPage')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!nextPage || isLoading}
                onClick={() => nextPage && void runSearch(nextPage, query, languages)}
              >
                {t('nextPage')}
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => {
              const isImporting = importingUrl === item.downloadUrl;
              const isImported = Boolean(importedUrls[item.downloadUrl]);

              return (
                <Card key={item.downloadUrl} className="overflow-hidden">
                  <CardContent className="flex gap-4 p-4">
                    <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      {item.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[var(--ink-secondary)]">
                          <BookOpen className="size-5" />
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="line-clamp-2 font-serif text-base leading-snug font-semibold text-[var(--ink-primary)]">
                            {item.title}
                          </h3>
                          <Badge variant="secondary" className="shrink-0 uppercase">
                            {item.format}
                          </Badge>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                          {item.author}
                        </p>
                        {item.description && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        {item.language ? (
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {item.language}
                          </Badge>
                        ) : (
                          <span />
                        )}

                        {isImported ? (
                          <div className="flex items-center gap-2">
                            <Badge variant="ready">
                              <CheckCircle2 className="size-3" />
                              {t('imported')}
                            </Badge>
                            <Link
                              href="/library"
                              className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                            >
                              {t('viewInLibrary')}
                            </Link>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={isImporting || Boolean(importingUrl)}
                            onClick={() => void handleImport(item)}
                          >
                            {isImporting ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Download className="size-3.5" />
                            )}
                            <span>{isImporting ? t('importing') : t('importButton')}</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
