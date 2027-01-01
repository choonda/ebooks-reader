'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Pencil, Trash2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { buildReaderJumpUrl } from '@/lib/reader/locator';
import { cn } from '@/lib/utils';
import type { Highlight, HighlightColor, Tag } from '@/types/domain';

interface HighlightCardProps {
  highlight: Highlight;
  allTags: Tag[];
  onUpdated: (highlight: Highlight) => void;
  onDeleted: (highlightId: string) => void;
}

const SWATCH_BORDER: Record<HighlightColor, string> = {
  amber: 'border-l-[#D97706]',
  sage: 'border-l-[#65A30D]',
  sky: 'border-l-[#0284C7]',
  rose: 'border-l-[#E11D48]',
};

const SWATCH_BG: Record<HighlightColor, string> = {
  amber: 'bg-[var(--hl-amber-bg)]',
  sage: 'bg-[var(--hl-sage-bg)]',
  sky: 'bg-[var(--hl-sky-bg)]',
  rose: 'bg-[var(--hl-rose-bg)]',
};

export function HighlightCard({
  highlight,
  allTags,
  onUpdated,
  onDeleted,
}: HighlightCardProps) {
  const t = useTranslations('notes');

  const [isEditing, setIsEditing] = React.useState(false);
  const [noteDraft, setNoteDraft] = React.useState(highlight.noteText);
  const [colorDraft, setColorDraft] = React.useState<HighlightColor>(highlight.color);
  const [tagIdsDraft, setTagIdsDraft] = React.useState<string[]>(
    highlight.tags.map((tag) => tag.id)
  );
  const [isSaving, setIsSaving] = React.useState(false);

  const jumpUrl = React.useMemo(() => {
    try {
      return buildReaderJumpUrl(highlight.bookId, highlight.locator);
    } catch {
      return `/read/${highlight.bookId}`;
    }
  }, [highlight.bookId, highlight.locator]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch(`/api/highlights/${highlight.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          color: colorDraft,
          noteText: noteDraft.trim(),
          tagIds: tagIdsDraft,
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as Highlight;
        onUpdated(updated);
        setIsEditing(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    const res = await fetch(`/api/highlights/${highlight.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onDeleted(highlight.id);
    }
  };

  const toggleTag = (tagId: string) => {
    setTagIdsDraft((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  return (
    <article
      className={cn(
        'rounded-xl border border-[var(--border-subtle)] border-l-4 bg-[var(--bg-elevated)] p-5 shadow-xs transition-shadow hover:shadow-sm',
        SWATCH_BORDER[highlight.color]
      )}
    >
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold text-[var(--ink-primary)]">
            {highlight.bookTitle ?? 'Untitled Book'}
          </span>
          {highlight.chapterTitle && (
            <>
              <span>·</span>
              <span className="truncate">{highlight.chapterTitle}</span>
            </>
          )}
        </div>

        <Button asChild size="sm" variant="outline" className="h-7 px-2.5 text-xs">
          <Link href={jumpUrl}>
            <span>{t('jumpToBook')}</span>
            <ArrowUpRight className="size-3.5" />
          </Link>
        </Button>
      </div>

      {/* Quote */}
      <blockquote
        className={cn(
          'rounded-lg px-3.5 py-2.5 font-serif text-[15px] leading-relaxed text-[var(--ink-primary)]',
          SWATCH_BG[highlight.color]
        )}
      >
        “{highlight.quoteText}”
      </blockquote>

      {/* Note or Inline Editor */}
      {isEditing ? (
        <div className="mt-3 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="flex items-center gap-2">
            {(['amber', 'sage', 'sky', 'rose'] as HighlightColor[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColorDraft(c)}
                className={cn(
                  'size-5 cursor-pointer rounded-full border-2',
                  colorDraft === c ? 'border-[var(--ink-primary)] scale-110' : 'border-transparent'
                )}
                style={{
                  backgroundColor:
                    c === 'amber'
                      ? '#D97706'
                      : c === 'sage'
                        ? '#65A30D'
                        : c === 'sky'
                          ? '#0284C7'
                          : '#E11D48',
                }}
              />
            ))}
          </div>

          <textarea
            rows={3}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          />

          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {allTags.map((tag) => {
                const selected = tagIdsDraft.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px]',
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)]'
                    )}
                  >
                    #{tag.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => {
                setNoteDraft(highlight.noteText);
                setColorDraft(highlight.color);
                setTagIdsDraft(highlight.tags.map((tg) => tg.id));
                setIsEditing(false);
              }}
            >
              <X className="size-3.5" />
              <span>{t('cancel')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={() => void handleSave()}
            >
              <Check className="size-3.5" />
              <span>{t('saveNote')}</span>
            </Button>
          </div>
        </div>
      ) : (
        highlight.noteText && (
          <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {highlight.noteText}
          </p>
        )
      )}

      {/* Footer Tags + Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {highlight.tags.map((tag) => (
            <Badge key={tag.id} variant="secondary" className="text-[11px]">
              #{tag.name}
            </Badge>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setIsEditing((prev) => !prev)}
            className="h-7 px-2 text-xs"
          >
            <Pencil className="size-3" />
            <span>{t('editNote')}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void handleDelete()}
            className="h-7 px-2 text-xs hover:text-[var(--badge-failed-fg)]"
          >
            <Trash2 className="size-3" />
            <span>{t('delete')}</span>
          </Button>
        </div>
      </div>
    </article>
  );
}
