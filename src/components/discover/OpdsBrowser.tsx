'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Download,
  FolderOpen,
  Globe,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { OpdsFeedResult } from '@/lib/book-sources/opds';
import type { DiscoverItem } from '@/types/domain';

interface OpdsBrowserProps {
  supabaseConfigured: boolean;
}

const EXAMPLE_FEEDS = [
  {
    label: 'Standard Ebooks OPDS',
    url: 'https://standardebooks.org/feeds/opds',
  },
  {
    label: 'Feedbooks Public Domain',
    url: 'https://catalog.feedbooks.com/publicdomain/browse/top.atom',
  },
];

export function OpdsBrowser({ supabaseConfigured }: OpdsBrowserProps) {
  const t = useTranslations('discover');

  const [feedUrl, setFeedUrl] = React.useState('');
  const [history, setHistory] = React.useState<string[]>([]);
  const [feed, setFeed] = React.useState<OpdsFeedResult | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [importingUrl, setImportingUrl] = React.useState<string | null>(null);
  const [importedUrls, setImportedUrls] = React.useState<Record<string, boolean>>({});

  const loadFeed = async (targetUrl: string, pushHistory = true) => {
    if (!supabaseConfigured) {
      setErrorMessage(t('unconfiguredHint'));
      return;
    }

    const trimmed = targetUrl.trim();
    if (!trimmed) return;

    setErrorMessage(null);
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/discover/opds?url=${encodeURIComponent(trimmed)}`
      );
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to parse OPDS feed.');
      }

      if (pushHistory && feedUrl && feedUrl !== trimmed && feed) {
        setHistory((prev) => [...prev, feedUrl]);
      }
      setFeedUrl(trimmed);
      setFeed(payload as OpdsFeedResult);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to parse OPDS feed.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setHistory([]);
    void loadFeed(feedUrl, false);
  };

  const handleGoBack = () => {
    if (history.length === 0) return;
    const previousUrl = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    void loadFeed(previousUrl, false);
  };

  const handleImport = async (item: DiscoverItem) => {
    setErrorMessage(null);
    setImportingUrl(item.downloadUrl);

    try {
      const res = await fetch('/api/discover/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'opds',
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
        throw new Error(payload?.error?.message ?? 'Failed to import OPDS book.');
      }

      setImportedUrls((prev) => ({ ...prev, [item.downloadUrl]: true }));
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to import OPDS book.'
      );
    } finally {
      setImportingUrl(null);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-3">
        <Label htmlFor="opds-url">{t('opds.urlLabel')}</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
            <Input
              id="opds-url"
              type="url"
              required
              value={feedUrl}
              onChange={(e) => setFeedUrl(e.target.value)}
              placeholder={t('opds.urlPlaceholder')}
              className="pl-9"
            />
          </div>
          <Button type="submit" disabled={isLoading || !feedUrl.trim()}>
            {isLoading && <Loader2 className="size-4 animate-spin" />}
            <span>{isLoading ? t('opds.loading') : t('opds.loadButton')}</span>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <span>{t('opds.examplesLabel')}</span>
          {EXAMPLE_FEEDS.map((example) => (
            <button
              key={example.url}
              type="button"
              onClick={() => {
                setHistory([]);
                setFeedUrl(example.url);
                void loadFeed(example.url, false);
              }}
              className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              {example.label}
            </button>
          ))}
        </div>

        <p className="flex items-start gap-1.5 text-xs text-[var(--ink-secondary)]">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span>{t('opds.securityHint')}</span>
        </p>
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

      {feed && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              {history.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGoBack}
                  disabled={isLoading}
                >
                  <ArrowLeft className="size-3.5" />
                  <span>{t('opds.backStep')}</span>
                </Button>
              )}
              <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
                {feed.feedTitle}
              </h2>
            </div>
          </div>

          {feed.navigationLinks.length === 0 && feed.items.length === 0 && (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
                {t('opds.emptyFeed')}
              </CardContent>
            </Card>
          )}

          {feed.navigationLinks.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
                {t('opds.categoriesTitle')}
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {feed.navigationLinks.map((nav) => (
                  <button
                    key={nav.href}
                    type="button"
                    disabled={isLoading}
                    onClick={() => void loadFeed(nav.href, true)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-left transition-colors hover:border-[var(--accent-primary)]/50 hover:bg-[var(--bg-surface)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <FolderOpen className="size-4 shrink-0 text-[var(--accent-primary)]" />
                      <span className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {nav.title}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[var(--ink-secondary)]" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {feed.items.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
                {t('opds.booksTitle')}
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {feed.items.map((item) => {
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
                              <h4 className="line-clamp-2 font-serif text-base leading-snug font-semibold text-[var(--ink-primary)]">
                                {item.title}
                              </h4>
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

                          <div className="flex items-center justify-end gap-2 pt-1">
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
            </section>
          )}
        </div>
      )}
    </div>
  );
}
