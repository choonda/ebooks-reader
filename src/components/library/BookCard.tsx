'use client';

import * as React from 'react';
import Link, { useLinkStatus } from 'next/link';
import { BookOpen, Loader2, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Book, BookStatus } from '@/types/domain';

interface BookCardProps {
  book: Book;
  compact?: boolean;
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
  onIndex?: (book: Book) => void;
  onQuickStatusChange?: (book: Book, status: BookStatus) => void;
}

const SPINE_GRADIENTS = [
  'from-[#EFE5D5] to-[#DFCEB3] text-[#4A3828]',
  'from-[#E5ECE2] to-[#CDD9C7] text-[#2F4229]',
  'from-[#E3EAF0] to-[#C8D6E3] text-[#24394A]',
  'from-[#F1E4E4] to-[#DFC8C8] text-[#4E2A2A]',
];

function getCoverStyle(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return SPINE_GRADIENTS[hash % SPINE_GRADIENTS.length];
}

function OpenReaderContent({ label }: { label: string }) {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" />
      ) : (
        <BookOpen className="size-3.5 shrink-0" />
      )}
      <span className="truncate">{label}</span>
    </>
  );
}

export function BookCard({
  book,
  compact = false,
  onEdit,
  onDelete,
  onIndex,
}: BookCardProps) {
  const t = useTranslations('library');
  const progressPercent = Math.round(Math.min(1, Math.max(0, book.progressPct)) * 100);

  const indexBadge =
    book.indexStatus === 'ready'
      ? { variant: 'ready' as const, label: t('badgeReady') }
      : book.indexStatus === 'indexing'
        ? {
            variant: 'indexing' as const,
            label: t('badgeIndexing', { progress: book.indexProgress }),
          }
        : book.indexStatus === 'failed'
          ? { variant: 'failed' as const, label: t('badgeFailed') }
          : { variant: 'none' as const, label: t('badgeNotIndexed') };

  const statusLabel =
    book.status === 'reading'
      ? t('filterStatusReading')
      : book.status === 'finished'
        ? t('filterStatusFinished')
        : t('filterStatusWant');

  if (compact) {
    return (
      <div className="flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 shadow-xs transition-shadow hover:shadow-sm sm:gap-4 sm:p-3.5">
        <Link
          href={`/read/${book.id}`}
          className="relative h-20 w-14 shrink-0 overflow-hidden rounded-md border border-[var(--border-subtle)]"
        >
          {book.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={book.coverUrl}
              alt={book.title}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              className={`flex h-full w-full items-center justify-center bg-gradient-to-br p-1.5 text-center font-serif text-xs font-semibold ${getCoverStyle(book.id)}`}
            >
              <span className="line-clamp-3 leading-tight">{book.title}</span>
            </div>
          )}
        </Link>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex min-w-0 items-start justify-between gap-2">
            <Link
              href={`/read/${book.id}`}
              className="min-w-0 flex-1 truncate font-serif text-sm font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] sm:text-base"
            >
              {book.title}
            </Link>
            <button
              type="button"
              onClick={() => onIndex?.(book)}
              className="shrink-0 cursor-pointer"
            >
              <Badge variant={indexBadge.variant}>
                {book.indexStatus === 'ready' && <Sparkles className="size-3" />}
                {indexBadge.label}
              </Badge>
            </button>
          </div>

          <p className="truncate text-xs text-[var(--ink-secondary)]">{book.author}</p>

          <div className="flex items-center gap-2 pt-1">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="text-[11px] font-medium tabular-nums text-[var(--ink-secondary)]">
              {progressPercent}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="group flex w-full min-w-0 flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xs transition-all hover:border-[var(--accent-primary)]/40 hover:shadow-sm">
      {/* Book Cover */}
      <Link
        href={`/read/${book.id}`}
        className="relative aspect-[3/4] w-full overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      >
        {book.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={book.coverUrl}
            alt={book.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            className={`flex h-full w-full flex-col justify-between bg-gradient-to-br p-3.5 sm:p-5 ${getCoverStyle(book.id)}`}
          >
            <span className="text-[10px] font-semibold tracking-widest uppercase opacity-70">
              {book.format.toUpperCase()}
            </span>
            <div>
              <h3 className="line-clamp-4 font-serif text-sm leading-snug font-semibold sm:text-lg">
                {book.title}
              </h3>
              <p className="mt-1.5 truncate text-[11px] opacity-80 sm:mt-2 sm:text-xs">{book.author}</p>
            </div>
          </div>
        )}

        <div className="absolute top-2 left-2 flex items-center gap-1 sm:top-2.5 sm:left-2.5 sm:gap-1.5">
          <Badge variant="secondary" className="bg-[var(--bg-elevated)]/90 px-1.5 text-[10px] backdrop-blur-xs uppercase sm:px-2 sm:text-[11px]">
            {book.format}
          </Badge>
        </div>

        <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onIndex?.(book);
            }}
            className="cursor-pointer"
          >
            <Badge variant={indexBadge.variant} className="px-1.5 text-[10px] shadow-xs hover:opacity-90 sm:px-2 sm:text-[11px]">
              {book.indexStatus === 'ready' && <Sparkles className="size-3" />}
              {indexBadge.label}
            </Badge>
          </button>
        </div>
      </Link>

      {/* Metadata & Progress */}
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={`/read/${book.id}`}
            className="line-clamp-2 break-words font-serif text-sm leading-snug font-semibold text-[var(--ink-primary)] hover:text-[var(--accent-primary)] sm:text-base"
          >
            {book.title}
          </Link>
          <p className="truncate text-[11px] text-[var(--ink-secondary)] sm:text-xs">{book.author}</p>
        </div>

        <div className="mt-2.5 space-y-1 sm:mt-3 sm:space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
            <span>{statusLabel}</span>
            <span className="tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Actions */}
        <div className="mt-3 flex items-center justify-between gap-1 border-t border-[var(--border-subtle)] pt-2.5 sm:mt-4 sm:gap-1.5 sm:pt-3">
          <Button asChild size="sm" variant="secondary" className="min-w-0 flex-1 px-2 text-xs sm:px-3">
            <Link href={`/read/${book.id}`}>
              <OpenReaderContent
                label={progressPercent > 0 ? t('resumeReader') : t('openReader')}
              />
            </Link>
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={t('editMetadata')}
            aria-label={t('editMetadata')}
            onClick={() => onEdit(book)}
            className="size-8 shrink-0"
          >
            <Pencil className="size-3.5" />
          </Button>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            title={t('deleteBook')}
            aria-label={t('deleteBook')}
            onClick={() => onDelete(book)}
            className="size-8 shrink-0 hover:text-[var(--badge-failed-fg)]"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </article>
  );
}
