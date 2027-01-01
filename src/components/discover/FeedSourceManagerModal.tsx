'use client';

import * as React from 'react';
import {
  AlertCircle,
  Globe,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { DiscoverFeedSource, FeedLanguage } from '@/types/domain';

interface FeedSourceManagerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sources: DiscoverFeedSource[];
  onSourcesChanged: () => void;
}

export function FeedSourceManagerModal({
  open,
  onOpenChange,
  sources,
  onSourcesChanged,
}: FeedSourceManagerModalProps) {
  const t = useTranslations('discover.sources');

  const [url, setUrl] = React.useState('');
  const [name, setName] = React.useState('');
  const [language, setLanguage] = React.useState<FeedLanguage>('zh');
  const [isAdding, setIsAdding] = React.useState(false);
  const [busySourceId, setBusySourceId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleToggle = async (source: DiscoverFeedSource) => {
    setErrorMessage(null);
    setBusySourceId(source.id);
    try {
      const res = await fetch(`/api/discover/sources/${source.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to update source.');
      }
      onSourcesChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update source.'
      );
    } finally {
      setBusySourceId(null);
    }
  };

  const handleDelete = async (source: DiscoverFeedSource) => {
    setErrorMessage(null);
    setBusySourceId(source.id);
    try {
      const res = await fetch(`/api/discover/sources/${source.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload?.error?.message ?? 'Failed to delete source.');
      }
      onSourcesChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to delete source.'
      );
    } finally {
      setBusySourceId(null);
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setErrorMessage(null);
    setIsAdding(true);
    try {
      const res = await fetch('/api/discover/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: url.trim(),
          name: name.trim() || undefined,
          language,
          category: 'tech',
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to add RSS feed.');
      }

      setUrl('');
      setName('');
      onSourcesChanged();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to add RSS feed.'
      );
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">{t('modalTitle')}</DialogTitle>
          <DialogDescription>{t('modalSubtitle')}</DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3 py-2 text-xs text-[var(--badge-failed-fg)]"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Existing built-in & custom sources */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
            {t('currentList')}
          </h3>
          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
            {sources.map((source) => {
              const isBusy = busySourceId === source.id;
              return (
                <div
                  key={source.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {source.name}
                      </span>
                      <Badge variant="outline" className="text-[10px] uppercase">
                        {source.language}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {source.isBuiltin ? t('builtinBadge') : t('customBadge')}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                      {source.url}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={source.enabled ? 'default' : 'outline'}
                      disabled={isBusy}
                      onClick={() => void handleToggle(source)}
                      className="h-7 px-2.5 text-xs"
                    >
                      {isBusy ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : source.enabled ? (
                        t('enabled')
                      ) : (
                        t('disabled')
                      )}
                    </Button>

                    {!source.isBuiltin && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        disabled={isBusy}
                        aria-label={t('deleteSource')}
                        onClick={() => void handleDelete(source)}
                        className="size-7 text-[var(--ink-secondary)] hover:text-[var(--badge-failed-fg)]"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Custom RSS Form */}
        <form
          onSubmit={handleAddCustom}
          className="space-y-3 border-t border-[var(--border-subtle)] pt-4"
        >
          <h3 className="text-xs font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
            {t('addCustomTitle')}
          </h3>

          <div className="space-y-1.5">
            <Label htmlFor="custom-rss-url">{t('urlLabel')}</Label>
            <div className="relative">
              <Globe className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
              <Input
                id="custom-rss-url"
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t('urlPlaceholder')}
                className="pl-9"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="custom-rss-name">{t('nameLabel')}</Label>
              <Input
                id="custom-rss-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('namePlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="custom-rss-lang">{t('languageLabel')}</Label>
              <select
                id="custom-rss-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value as FeedLanguage)}
                className="h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)]"
              >
                <option value="zh">中文 (ZH)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>
          </div>

          <p className="flex items-start gap-1.5 text-[11px] text-[var(--ink-secondary)]">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-primary)]" />
            <span>{t('securityHint')}</span>
          </p>

          <div className="flex justify-end">
            <Button type="submit" disabled={isAdding || !url.trim()}>
              {isAdding ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Plus className="size-4" />
              )}
              <span>{isAdding ? t('adding') : t('addButton')}</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
