'use client';

import * as React from 'react';
import { Loader2, Search, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Book, BookStatus, MetadataCandidate } from '@/types/domain';

interface MetadataEnrichModalProps {
  book: Book | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: (book: Book) => void;
}

export function MetadataEnrichModal({
  book,
  open,
  onOpenChange,
  onUpdated,
}: MetadataEnrichModalProps) {
  const t = useTranslations('library');

  const [title, setTitle] = React.useState('');
  const [author, setAuthor] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState<BookStatus>('want');
  const [coverPath, setCoverPath] = React.useState('');

  const [lookupQuery, setLookupQuery] = React.useState('');
  const [candidates, setCandidates] = React.useState<MetadataCandidate[]>([]);
  const [hasSearched, setHasSearched] = React.useState(false);
  const [isSearching, setIsSearching] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (book && open) {
      setTitle(book.title);
      setAuthor(book.author);
      setDescription(book.description ?? '');
      setStatus(book.status);
      setCoverPath(book.coverPath ?? '');
      setLookupQuery(
        book.author && book.author !== 'Unknown'
          ? `${book.title} ${book.author}`
          : book.title
      );
      setCandidates([]);
      setHasSearched(false);
      setErrorMessage(null);
    }
  }, [book, open]);

  if (!book) return null;

  const handleLookup = async () => {
    setErrorMessage(null);
    setIsSearching(true);
    setHasSearched(true);

    try {
      const cleaned = lookupQuery.trim();
      const looksLikeIsbn = /^[\d-]{10,17}$/.test(cleaned);
      const res = await fetch(`/api/books/${book.id}/enrich`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          looksLikeIsbn
            ? { isbn: cleaned.replace(/-/g, '') }
            : { query: cleaned }
        ),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Metadata lookup failed.');
      }

      setCandidates(Array.isArray(payload.candidates) ? payload.candidates : []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Metadata lookup failed.'
      );
    } finally {
      setIsSearching(false);
    }
  };

  const applyCandidate = (candidate: MetadataCandidate) => {
    setTitle(candidate.title);
    setAuthor(candidate.author);
    if (candidate.description) {
      setDescription(candidate.description);
    }
    if (candidate.coverUrl) {
      setCoverPath(candidate.coverUrl);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSaving(true);

    try {
      const res = await fetch(`/api/books/${book.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          author: author.trim() || 'Unknown',
          description: description.trim() || null,
          status,
          coverPath: coverPath.trim() || null,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to update metadata.');
      }

      onUpdated(payload as Book);
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update metadata.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('enrich.title')}</DialogTitle>
          <DialogDescription>{t('enrich.subtitle')}</DialogDescription>
        </DialogHeader>

        {/* Online Enrichment Search */}
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <Label htmlFor="enrich-lookup">{t('enrich.searchLabel')}</Label>
          <div className="flex gap-2">
            <Input
              id="enrich-lookup"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder={t('enrich.searchPlaceholder')}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLookup();
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleLookup()}
              disabled={isSearching || !lookupQuery.trim()}
            >
              {isSearching ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Search className="size-4" />
              )}
              <span>{isSearching ? t('enrich.searching') : t('enrich.searchButton')}</span>
            </Button>
          </div>

          {hasSearched && !isSearching && candidates.length === 0 && (
            <p className="text-xs text-[var(--ink-secondary)]">
              {t('enrich.noCandidates')}
            </p>
          )}

          {candidates.length > 0 && (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {candidates.map((candidate, idx) => (
                <div
                  key={`${candidate.provider}-${candidate.title}-${idx}`}
                  className="flex items-start gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                >
                  {candidate.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={candidate.coverUrl}
                      alt={candidate.title}
                      className="h-14 w-10 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                      <Sparkles className="size-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                        {candidate.title}
                      </p>
                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                        {candidate.provider === 'google_books'
                          ? t('enrich.providerGoogle')
                          : t('enrich.providerOpenLibrary')}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-[var(--ink-secondary)]">
                      {candidate.author}
                    </p>
                    {candidate.description && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--ink-secondary)]">
                        {candidate.description}
                      </p>
                    )}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => applyCandidate(candidate)}
                  >
                    {t('enrich.applyCandidate')}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3 py-2 text-xs text-[var(--badge-failed-fg)]"
          >
            {errorMessage}
          </div>
        )}

        {/* Editable Metadata Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-title">{t('enrich.fieldTitle')}</Label>
              <Input
                id="edit-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-author">{t('enrich.fieldAuthor')}</Label>
              <Input
                id="edit-author"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-status">{t('enrich.fieldStatus')}</Label>
              <select
                id="edit-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookStatus)}
                className="flex h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              >
                <option value="want">{t('filterStatusWant')}</option>
                <option value="reading">{t('filterStatusReading')}</option>
                <option value="finished">{t('filterStatusFinished')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-cover">{t('enrich.fieldCoverUrl')}</Label>
              <Input
                id="edit-cover"
                value={coverPath}
                onChange={(e) => setCoverPath(e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-description">{t('enrich.fieldDescription')}</Label>
            <textarea
              id="edit-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="flex w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              {t('cancel')}
            </Button>
            <Button type="submit" disabled={isSaving || !title.trim()}>
              {isSaving && <Loader2 className="size-4 animate-spin" />}
              <span>{isSaving ? t('enrich.saving') : t('enrich.save')}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
