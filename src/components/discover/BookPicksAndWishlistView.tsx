'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  BookHeart,
  BookOpen,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type {
  AiBookPick,
  Locale,
  MetadataCandidate,
  WishlistItem,
  WishlistStatus,
} from '@/types/domain';

interface BookPicksAndWishlistViewProps {
  supabaseConfigured: boolean;
}

const TOPIC_KEYS = [
  'ai_tech',
  'engineering',
  'product_business',
  'scifi',
  'psychology',
  'history_society',
] as const;

export function BookPicksAndWishlistView({
  supabaseConfigured,
}: BookPicksAndWishlistViewProps) {
  const t = useTranslations('discover');
  const locale = useLocale() as Locale;

  // Top section: AI Book Picks
  const [selectedTopics, setSelectedTopics] = React.useState<string[]>(['ai_tech']);
  const [customPrompt, setCustomPrompt] = React.useState('');
  const [includeBookshelf, setIncludeBookshelf] = React.useState(true);
  const [picks, setPicks] = React.useState<AiBookPick[]>([]);
  const [isRecommending, setIsRecommending] = React.useState(false);
  const [picksError, setPicksError] = React.useState<string | null>(null);

  // Bottom section: Wishlist + Manual Search
  const [wishlist, setWishlist] = React.useState<WishlistItem[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<'all' | WishlistStatus>('all');
  const [isLoadingWishlist, setIsLoadingWishlist] = React.useState(false);
  const [wishlistError, setWishlistError] = React.useState<string | null>(null);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const [showManualSearch, setShowManualSearch] = React.useState(false);
  const [manualQuery, setManualQuery] = React.useState('');
  const [manualCandidates, setManualCandidates] = React.useState<MetadataCandidate[]>([]);
  const [isSearchingManual, setIsSearchingManual] = React.useState(false);
  const [manualSearched, setManualSearched] = React.useState(false);

  const loadWishlist = React.useCallback(async () => {
    if (!supabaseConfigured) return;
    setIsLoadingWishlist(true);
    try {
      const res = await fetch('/api/wishlist');
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to load wishlist.');
      }
      setWishlist(Array.isArray(payload.items) ? payload.items : []);
    } catch (err) {
      setWishlistError(
        err instanceof Error ? err.message : 'Failed to load wishlist.'
      );
    } finally {
      setIsLoadingWishlist(false);
    }
  }, [supabaseConfigured]);

  React.useEffect(() => {
    void loadWishlist();
  }, [loadWishlist]);

  const wishlistTitleSet = React.useMemo(
    () => new Set(wishlist.map((item) => item.title.trim().toLowerCase())),
    [wishlist]
  );

  const toggleTopic = (key: string) => {
    setSelectedTopics((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleGeneratePicks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseConfigured) return;
    setPicksError(null);
    setIsRecommending(true);

    try {
      const topicLabels = selectedTopics.map((key) => t(`books.topics.${key}`));
      const res = await fetch('/api/discover/book-picks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topics: topicLabels,
          prompt: customPrompt.trim(),
          includeBookshelf,
          locale,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(
          payload?.error?.message ?? 'Failed to generate book recommendations.'
        );
      }
      setPicks(Array.isArray(payload.picks) ? payload.picks : []);
    } catch (err) {
      setPicksError(
        err instanceof Error
          ? err.message
          : 'Failed to generate book recommendations.'
      );
    } finally {
      setIsRecommending(false);
    }
  };

  const handleAddToWishlist = async (payload: {
    title: string;
    author: string;
    description: string | null;
    coverUrl: string | null;
    isbn: string | null;
    reason: string;
    tags: string[];
    source: 'ai' | 'manual';
  }) => {
    if (!supabaseConfigured) return;
    setWishlistError(null);
    setBusyKey(`add:${payload.title}`);
    try {
      const res = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const created = await res.json();
      if (!res.ok) {
        throw new Error(created?.error?.message ?? 'Failed to add to wishlist.');
      }
      setWishlist((prev) => [created as WishlistItem, ...prev]);
    } catch (err) {
      setWishlistError(
        err instanceof Error ? err.message : 'Failed to add to wishlist.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleStatus = async (item: WishlistItem) => {
    setWishlistError(null);
    setBusyKey(item.id);
    const nextStatus: WishlistStatus = item.status === 'want' ? 'acquired' : 'want';
    try {
      const res = await fetch(`/api/wishlist/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const updated = await res.json();
      if (!res.ok) {
        throw new Error(updated?.error?.message ?? 'Failed to update status.');
      }
      setWishlist((prev) =>
        prev.map((w) => (w.id === item.id ? (updated as WishlistItem) : w))
      );
    } catch (err) {
      setWishlistError(
        err instanceof Error ? err.message : 'Failed to update status.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteWishlist = async (item: WishlistItem) => {
    setWishlistError(null);
    setBusyKey(item.id);
    try {
      const res = await fetch(`/api/wishlist/${item.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.error?.message ?? 'Failed to remove item.');
      }
      setWishlist((prev) => prev.filter((w) => w.id !== item.id));
    } catch (err) {
      setWishlistError(
        err instanceof Error ? err.message : 'Failed to remove item.'
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim() || !supabaseConfigured) return;
    setWishlistError(null);
    setIsSearchingManual(true);
    setManualSearched(false);

    try {
      const res = await fetch(
        `/api/discover/book-search?q=${encodeURIComponent(manualQuery.trim())}`
      );
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to search books.');
      }
      setManualCandidates(
        Array.isArray(payload.candidates) ? payload.candidates : []
      );
      setManualSearched(true);
    } catch (err) {
      setWishlistError(
        err instanceof Error ? err.message : 'Failed to search books.'
      );
    } finally {
      setIsSearchingManual(false);
    }
  };

  const filteredWishlist = React.useMemo(() => {
    if (statusFilter === 'all') return wishlist;
    return wishlist.filter((item) => item.status === statusFilter);
  }, [statusFilter, wishlist]);

  return (
    <div className="space-y-8">
      {/* Top Section: AI Book Picks */}
      <section className="space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--accent-primary)]" />
            <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
              {t('books.aiTitle')}
            </h2>
          </div>
          <p className="text-xs text-[var(--ink-secondary)]">
            {t('books.aiSubtitle')}
          </p>
        </div>

        <Card>
          <CardContent className="space-y-4 p-4 sm:p-5">
            <form onSubmit={handleGeneratePicks} className="space-y-4">
              {/* Preset topic chips */}
              <div className="flex flex-wrap gap-2">
                {TOPIC_KEYS.map((key) => {
                  const active = selectedTopics.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleTopic(key)}
                      className={cn(
                        'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--ink-primary)]'
                      )}
                    >
                      {t(`books.topics.${key}`)}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder={t('books.promptPlaceholder')}
                  className="flex-1"
                />
                <Button
                  type="submit"
                  disabled={!supabaseConfigured || isRecommending}
                  className="shrink-0"
                >
                  {isRecommending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Sparkles className="size-4" />
                  )}
                  <span>
                    {isRecommending
                      ? t('books.recommending')
                      : t('books.recommendButton')}
                  </span>
                </Button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={includeBookshelf}
                  onChange={(e) => setIncludeBookshelf(e.target.checked)}
                  className="size-3.5 rounded border-[var(--border-subtle)] accent-[var(--accent-primary)]"
                />
                <span>{t('books.includeBookshelf')}</span>
              </label>
            </form>

            {picksError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3 py-2 text-xs text-[var(--badge-failed-fg)]"
              >
                <AlertCircle className="size-4 shrink-0" />
                <span>{picksError}</span>
              </div>
            )}

            {picks.length > 0 && (
              <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 md:grid-cols-2">
                {picks.map((pick) => {
                  const alreadyInWishlist = wishlistTitleSet.has(
                    pick.title.trim().toLowerCase()
                  );
                  const isAdding = busyKey === `add:${pick.title}`;

                  return (
                    <Card
                      key={`${pick.title}-${pick.author}`}
                      className="overflow-hidden bg-[var(--bg-surface)]/40"
                    >
                      <CardContent className="flex gap-4 p-4">
                        <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          {pick.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pick.coverUrl}
                              alt={pick.title}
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
                                {pick.title}
                              </h3>
                              {pick.verified && (
                                <Badge
                                  variant="ready"
                                  className="shrink-0 text-[10px]"
                                >
                                  {t('books.verifiedBadge')}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                              {pick.author}
                            </p>
                            <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[var(--ink-primary)]/90">
                              {pick.reason}
                            </p>
                            {pick.tags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {pick.tags.map((tag) => (
                                  <Badge
                                    key={tag}
                                    variant="outline"
                                    className="text-[10px]"
                                  >
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex justify-end pt-1">
                            {alreadyInWishlist ? (
                              <Badge variant="ready">
                                <Check className="size-3" />
                                {t('books.inWishlist')}
                              </Badge>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isAdding}
                                onClick={() =>
                                  void handleAddToWishlist({
                                    title: pick.title,
                                    author: pick.author,
                                    description: pick.description,
                                    coverUrl: pick.coverUrl,
                                    isbn: pick.isbn,
                                    reason: pick.reason,
                                    tags: pick.tags,
                                    source: 'ai',
                                  })
                                }
                              >
                                {isAdding ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Plus className="size-3.5" />
                                )}
                                <span>{t('books.addToWishlist')}</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Bottom Section: Independent Wishlist */}
      <section className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BookHeart className="size-4 text-[var(--accent-primary)]" />
              <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
                {t('wishlist.title')} ({wishlist.length})
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              {t('wishlist.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
              {(['all', 'want', 'acquired'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    statusFilter === status
                      ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-2xs'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  )}
                >
                  {t(`wishlist.filter_${status}`)}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!supabaseConfigured}
              onClick={() => setShowManualSearch((prev) => !prev)}
            >
              <Search className="size-3.5" />
              <span>{t('wishlist.manualSearchToggle')}</span>
            </Button>
          </div>
        </div>

        {/* Manual Google Books / Open Library Search Drawer */}
        {showManualSearch && (
          <Card className="border-dashed bg-[var(--bg-surface)]/50">
            <CardContent className="space-y-4 p-4">
              <form
                onSubmit={handleManualSearch}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <Input
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder={t('wishlist.manualSearchPlaceholder')}
                  className="flex-1"
                />
                <Button
                  type="submit"
                  disabled={isSearchingManual || !manualQuery.trim()}
                >
                  {isSearchingManual ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Search className="size-4" />
                  )}
                  <span>{t('wishlist.manualSearchButton')}</span>
                </Button>
              </form>

              {manualSearched && manualCandidates.length === 0 && (
                <p className="text-xs text-[var(--ink-secondary)]">
                  {t('wishlist.manualNoResults')}
                </p>
              )}

              {manualCandidates.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                  {manualCandidates.map((cand, index) => {
                    const alreadyInWishlist = wishlistTitleSet.has(
                      cand.title.trim().toLowerCase()
                    );
                    const isAdding = busyKey === `add:${cand.title}`;

                    return (
                      <div
                        key={`${cand.title}-${cand.isbn ?? index}`}
                        className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                      >
                        <div className="h-16 w-12 shrink-0 overflow-hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                          {cand.coverUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cand.coverUrl}
                              alt={cand.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[var(--ink-secondary)]">
                              <BookOpen className="size-4" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <h4 className="truncate text-sm font-medium text-[var(--ink-primary)]">
                            {cand.title}
                          </h4>
                          <p className="truncate text-xs text-[var(--ink-secondary)]">
                            {cand.author}
                          </p>
                          {cand.isbn && (
                            <p className="text-[10px] text-[var(--ink-secondary)]">
                              ISBN {cand.isbn}
                            </p>
                          )}
                        </div>

                        {alreadyInWishlist ? (
                          <Badge variant="ready" className="shrink-0">
                            <Check className="size-3" />
                            {t('books.inWishlist')}
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isAdding}
                            onClick={() =>
                              void handleAddToWishlist({
                                title: cand.title,
                                author: cand.author,
                                description: cand.description ?? null,
                                coverUrl: cand.coverUrl ?? null,
                                isbn: cand.isbn ?? null,
                                reason: '',
                                tags: [],
                                source: 'manual',
                              })
                            }
                          >
                            {isAdding ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Plus className="size-3.5" />
                            )}
                            <span>{t('books.addToWishlist')}</span>
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {wishlistError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3 py-2 text-xs text-[var(--badge-failed-fg)]"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{wishlistError}</span>
          </div>
        )}

        {!supabaseConfigured ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center text-sm text-[var(--ink-secondary)]">
              {t('unconfiguredHint')}
            </CardContent>
          </Card>
        ) : isLoadingWishlist ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--ink-secondary)]">
            <Loader2 className="size-4 animate-spin" />
            <span>{t('wishlist.loading')}</span>
          </div>
        ) : filteredWishlist.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-10 text-center text-sm text-[var(--ink-secondary)]">
              {t('wishlist.empty')}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredWishlist.map((item) => {
              const isBusy = busyKey === item.id;
              return (
                <Card key={item.id} className="overflow-hidden">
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
                          <Badge
                            variant={
                              item.status === 'acquired' ? 'ready' : 'secondary'
                            }
                            className="shrink-0 text-[10px]"
                          >
                            {item.status === 'acquired'
                              ? t('wishlist.statusAcquired')
                              : t('wishlist.statusWant')}
                          </Badge>
                        </div>

                        <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                          {item.author}
                        </p>

                        {(item.reason || item.description) && (
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                            {item.reason || item.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(item)}
                            className="h-7 px-2.5 text-xs"
                          >
                            <CheckCircle2 className="size-3" />
                            <span>
                              {item.status === 'want'
                                ? t('wishlist.markAcquired')
                                : t('wishlist.markWant')}
                            </span>
                          </Button>

                          <Link
                            href="/library"
                            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
                          >
                            <Upload className="size-3" />
                            <span>{t('wishlist.uploadShortcut')}</span>
                          </Link>
                        </div>

                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={isBusy}
                          aria-label={t('wishlist.delete')}
                          onClick={() => void handleDeleteWishlist(item)}
                          className="size-7 text-[var(--ink-secondary)] hover:text-[var(--badge-failed-fg)]"
                        >
                          {isBusy ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="size-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
