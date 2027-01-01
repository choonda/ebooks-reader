'use client';

import * as React from 'react';
import {
  AlertCircle,
  Bookmark,
  ExternalLink,
  Loader2,
  MessageSquare,
  RefreshCw,
  Rss,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DailyDigestCard } from '@/components/discover/DailyDigestCard';
import { FeedSourceManagerModal } from '@/components/discover/FeedSourceManagerModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  DiscoverBookmark,
  DiscoverFeedItem,
  DiscoverFeedSource,
  FeedLanguage,
} from '@/types/domain';

interface TechFeedViewProps {
  supabaseConfigured: boolean;
}

interface FailedFeedNotice {
  sourceId: string;
  name: string;
  error: string;
}

function formatPublishedDate(iso: string | null): string {
  if (!iso) return '';
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const diffMinutes = Math.max(0, Math.floor((Date.now() - time) / 60_000));
  if (diffMinutes < 60) return `${diffMinutes}m`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d`;
  return new Date(time).toISOString().slice(0, 10);
}

export function TechFeedView({ supabaseConfigured }: TechFeedViewProps) {
  const t = useTranslations('discover');

  const [viewMode, setViewMode] = React.useState<'all' | 'bookmarks'>('all');
  const [langFilter, setLangFilter] = React.useState<'all' | FeedLanguage>('all');
  const [sourceFilter, setSourceFilter] = React.useState<string>('');
  const [searchQuery, setSearchQuery] = React.useState('');

  const [items, setItems] = React.useState<DiscoverFeedItem[]>([]);
  const [bookmarks, setBookmarks] = React.useState<DiscoverBookmark[]>([]);
  const [sources, setSources] = React.useState<DiscoverFeedSource[]>([]);
  const [failedSources, setFailedSources] = React.useState<FailedFeedNotice[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [busyBookmarkKey, setBusyBookmarkKey] = React.useState<string | null>(null);
  const [sourceModalOpen, setSourceModalOpen] = React.useState(false);

  const loadFeed = React.useCallback(
    async (refresh = false) => {
      if (!supabaseConfigured) return;
      setErrorMessage(null);
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }

      try {
        const params = new URLSearchParams();
        if (refresh) params.set('refresh', '1');

        const [feedRes, bookmarksRes] = await Promise.all([
          fetch(`/api/discover/feed?${params.toString()}`),
          fetch('/api/discover/bookmarks'),
        ]);

        const feedPayload = await feedRes.json();
        if (!feedRes.ok) {
          throw new Error(feedPayload?.error?.message ?? 'Failed to load feed.');
        }

        const bookmarksPayload = bookmarksRes.ok
          ? await bookmarksRes.json()
          : { bookmarks: [] };

        setItems(Array.isArray(feedPayload.items) ? feedPayload.items : []);
        setSources(Array.isArray(feedPayload.sources) ? feedPayload.sources : []);
        setFailedSources(
          Array.isArray(feedPayload.failedSources) ? feedPayload.failedSources : []
        );
        setBookmarks(
          Array.isArray(bookmarksPayload.bookmarks) ? bookmarksPayload.bookmarks : []
        );
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load tech news feed.'
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [supabaseConfigured]
  );

  React.useEffect(() => {
    void loadFeed(false);
  }, [loadFeed]);

  const handleToggleBookmark = async (item: {
    url: string;
    title: string;
    summary: string | null;
    sourceName: string;
    language: FeedLanguage;
    discussionUrl: string | null;
    publishedAt: string | null;
    bookmarkId: string | null;
  }) => {
    if (!supabaseConfigured) return;
    setErrorMessage(null);
    setBusyBookmarkKey(item.url);

    try {
      if (item.bookmarkId) {
        const res = await fetch(`/api/discover/bookmarks/${item.bookmarkId}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          throw new Error(payload?.error?.message ?? 'Failed to remove bookmark.');
        }

        setBookmarks((prev) => prev.filter((b) => b.id !== item.bookmarkId));
        setItems((prev) =>
          prev.map((i) =>
            i.url === item.url ? { ...i, bookmarked: false, bookmarkId: null } : i
          )
        );
      } else {
        const res = await fetch('/api/discover/bookmarks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: item.url,
            title: item.title,
            summary: item.summary,
            sourceName: item.sourceName,
            language: item.language,
            discussionUrl: item.discussionUrl,
            publishedAt: item.publishedAt,
          }),
        });
        const saved = await res.json();
        if (!res.ok) {
          throw new Error(saved?.error?.message ?? 'Failed to save bookmark.');
        }

        const bookmark = saved as DiscoverBookmark;
        setBookmarks((prev) => [bookmark, ...prev.filter((b) => b.url !== bookmark.url)]);
        setItems((prev) =>
          prev.map((i) =>
            i.url === item.url
              ? { ...i, bookmarked: true, bookmarkId: bookmark.id }
              : i
          )
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update bookmark.'
      );
    } finally {
      setBusyBookmarkKey(null);
    }
  };

  const displayedCards = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    if (viewMode === 'bookmarks') {
      return bookmarks
        .filter((b) => {
          if (langFilter !== 'all' && b.language !== langFilter) return false;
          if (sourceFilter) {
            const matchedSource = sources.find((s) => s.id === sourceFilter);
            if (matchedSource && b.sourceName !== matchedSource.name) return false;
          }
          if (
            q &&
            !b.title.toLowerCase().includes(q) &&
            !(b.summary?.toLowerCase().includes(q) ?? false) &&
            !b.sourceName.toLowerCase().includes(q)
          ) {
            return false;
          }
          return true;
        })
        .map((b) => ({
          key: b.id,
          title: b.title,
          url: b.url,
          summary: b.summary,
          sourceName: b.sourceName,
          language: b.language,
          publishedAt: b.publishedAt ?? b.createdAt,
          discussionUrl: b.discussionUrl,
          bookmarkId: b.id,
          bookmarked: true,
        }));
    }

    return items
      .filter((item) => {
        if (langFilter !== 'all' && item.language !== langFilter) return false;
        if (sourceFilter && item.sourceId !== sourceFilter) return false;
        if (
          q &&
          !item.title.toLowerCase().includes(q) &&
          !(item.summary?.toLowerCase().includes(q) ?? false) &&
          !item.sourceName.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        key: item.id,
        title: item.title,
        url: item.url,
        summary: item.summary,
        sourceName: item.sourceName,
        language: item.language,
        publishedAt: item.publishedAt,
        discussionUrl: item.discussionUrl,
        bookmarkId: item.bookmarkId,
        bookmarked: item.bookmarked,
      }));
  }, [bookmarks, items, langFilter, searchQuery, sourceFilter, sources, viewMode]);

  return (
    <div className="space-y-6">
      {/* On-demand AI Daily Digest */}
      <DailyDigestCard supabaseConfigured={supabaseConfigured} />

      {/* Filter & Controls Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* View Mode: All vs Bookmarks */}
          <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={cn(
                'cursor-pointer rounded-md px-3 py-1 text-xs font-medium transition-colors',
                viewMode === 'all'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              {t('feed.viewAll')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bookmarks')}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors',
                viewMode === 'bookmarks'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              <Bookmark className="size-3" />
              <span>
                {t('feed.viewBookmarks')} ({bookmarks.length})
              </span>
            </button>
          </div>

          {/* Language Pills + Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
              {(['all', 'zh', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLangFilter(code)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    langFilter === code
                      ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {code === 'all'
                    ? t('feed.langAll')
                    : code === 'zh'
                      ? '中文'
                      : 'EN'}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!supabaseConfigured || isRefreshing || isLoading}
              onClick={() => void loadFeed(true)}
            >
              <RefreshCw
                className={cn('size-3.5', isRefreshing && 'animate-spin')}
              />
              <span>{t('feed.refresh')}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!supabaseConfigured}
              onClick={() => setSourceModalOpen(true)}
            >
              <SlidersHorizontal className="size-3.5" />
              <span>{t('feed.manageSources')}</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('feed.searchPlaceholder')}
              className="pl-9"
            />
          </div>

          <select
            aria-label={t('feed.allSources')}
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)] sm:w-52"
          >
            <option value="">{t('feed.allSources')}</option>
            {sources
              .filter((s) => s.enabled)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.language.toUpperCase()})
                </option>
              ))}
          </select>
        </div>
      </div>

      {!supabaseConfigured && (
        <Card className="border-dashed">
          <CardContent className="py-8 text-center text-sm text-[var(--ink-secondary)]">
            {t('unconfiguredHint')}
          </CardContent>
        </Card>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-failed-fg)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {failedSources.length > 0 && viewMode === 'all' && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs text-[var(--ink-secondary)]">
          <Rss className="size-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span>
            {t('feed.partialFailure', {
              names: failedSources.map((s) => s.name).join('、'),
            })}
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--ink-secondary)]">
          <Loader2 className="size-4 animate-spin" />
          <span>{t('feed.loading')}</span>
        </div>
      ) : displayedCards.length === 0 && supabaseConfigured ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-sm text-[var(--ink-secondary)]">
            {viewMode === 'bookmarks'
              ? t('feed.emptyBookmarks')
              : t('feed.emptyFeed')}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {displayedCards.map((card) => {
            const isBusy = busyBookmarkKey === card.url;
            const timeLabel = formatPublishedDate(card.publishedAt);

            return (
              <Card
                key={card.key}
                className="flex flex-col justify-between transition-colors hover:border-[var(--accent-primary)]/40"
              >
                <CardContent className="flex flex-1 flex-col justify-between gap-3 p-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {card.sourceName}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] uppercase">
                          {card.language}
                        </Badge>
                        {timeLabel && (
                          <span className="text-[11px] text-[var(--ink-secondary)]">
                            {timeLabel}
                          </span>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isBusy}
                        aria-label={
                          card.bookmarked
                            ? t('feed.removeBookmark')
                            : t('feed.addBookmark')
                        }
                        onClick={() => void handleToggleBookmark(card)}
                        className={cn(
                          'size-7 shrink-0',
                          card.bookmarked
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        )}
                      >
                        {isBusy ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Bookmark
                            className={cn(
                              'size-4',
                              card.bookmarked && 'fill-current'
                            )}
                          />
                        )}
                      </Button>
                    </div>

                    <a
                      href={card.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block"
                    >
                      <h3 className="line-clamp-2 font-serif text-base leading-snug font-semibold text-[var(--ink-primary)] transition-colors group-hover:text-[var(--accent-primary)]">
                        {card.title}
                      </h3>
                    </a>

                    {card.summary && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {card.summary}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-2.5 text-xs">
                    <a
                      href={card.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      <span>{t('feed.readOriginal')}</span>
                      <ExternalLink className="size-3" />
                    </a>

                    {card.discussionUrl && (
                      <a
                        href={card.discussionUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                      >
                        <MessageSquare className="size-3" />
                        <span>{t('feed.discussion')}</span>
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <FeedSourceManagerModal
        open={sourceModalOpen}
        onOpenChange={setSourceModalOpen}
        sources={sources}
        onSourcesChanged={() => void loadFeed(true)}
      />
    </div>
  );
}
