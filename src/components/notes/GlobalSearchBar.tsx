'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Highlighter,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { buildReaderJumpUrl } from '@/lib/reader/locator';
import type { SearchResult } from '@/types/domain';

interface GlobalSearchBarProps {
  supabaseConfigured: boolean;
}

export function GlobalSearchBar({ supabaseConfigured }: GlobalSearchBarProps) {
  const t = useTranslations('notes');

  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = React.useState(false);
  const [isSearching, setIsSearching] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (!supabaseConfigured) {
      setErrorMessage(t('unconfiguredHint'));
      return;
    }

    setErrorMessage(null);
    setIsSearching(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Search failed.');
      }
      setResults(Array.isArray(payload.results) ? payload.results : []);
      setHasSearched(true);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setHasSearched(false);
    setErrorMessage(null);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={isSearching || !query.trim()}>
            {isSearching ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            <span>{isSearching ? t('searching') : t('searchButton')}</span>
          </Button>
          {hasSearched && (
            <Button type="button" variant="outline" onClick={handleClear}>
              <X className="size-4" />
              <span>{t('clearSearch')}</span>
            </Button>
          )}
        </div>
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

      {hasSearched && !isSearching && (
        <section className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h2 className="font-serif text-base font-semibold text-[var(--ink-primary)]">
            {t('searchResultsTitle', { count: results.length })}
          </h2>

          {results.length === 0 ? (
            <p className="py-4 text-xs text-[var(--ink-secondary)]">
              {t('noSearchResults')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {results.map((hit) => {
                let jumpUrl = `/read/${hit.bookId}`;
                try {
                  jumpUrl = buildReaderJumpUrl(hit.bookId, hit.locator);
                } catch {
                  // fallback to book root
                }

                return (
                  <Card key={`${hit.sourceType}-${hit.id}`}>
                    <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              hit.sourceType === 'highlight' ? 'indexing' : 'secondary'
                            }
                            className="text-[10px]"
                          >
                            {hit.sourceType === 'highlight' ? (
                              <Highlighter className="size-3" />
                            ) : (
                              <BookOpen className="size-3" />
                            )}
                            <span>
                              {hit.sourceType === 'highlight'
                                ? t('sourceHighlight')
                                : t('sourceChunk')}
                            </span>
                          </Badge>
                          <span className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                            {hit.bookTitle}
                          </span>
                          {hit.chapterTitle && (
                            <span className="truncate text-xs text-[var(--ink-secondary)]">
                              · {hit.chapterTitle}
                            </span>
                          )}
                        </div>
                        <p className="font-serif text-sm leading-relaxed text-[var(--ink-primary)]">
                          {hit.snippet}
                        </p>
                      </div>

                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                      >
                        <Link href={jumpUrl}>
                          <span>{t('jumpToBook')}</span>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
