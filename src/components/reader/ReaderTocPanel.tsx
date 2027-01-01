'use client';

import * as React from 'react';
import { BookMarked, Highlighter, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { TocItem } from '@/lib/reader/adapter';
import { cn } from '@/lib/utils';
import type { Highlight, HighlightColor, Tag } from '@/types/domain';

interface ReaderTocPanelProps {
  toc: TocItem[];
  highlights: Highlight[];
  tags: Tag[];
  activeTab: 'toc' | 'notes';
  onTabChange: (tab: 'toc' | 'notes') => void;
  onSelectToc: (item: TocItem) => void;
  onSelectHighlight: (highlight: Highlight) => void;
  onDeleteHighlight: (highlightId: string) => void;
}

const SWATCH_DOT: Record<HighlightColor, string> = {
  amber: 'bg-[#D97706]',
  sage: 'bg-[#65A30D]',
  sky: 'bg-[#0284C7]',
  rose: 'bg-[#E11D48]',
};

function TocTree({
  items,
  depth = 0,
  onSelect,
}: {
  items: TocItem[];
  depth?: number;
  onSelect: (item: TocItem) => void;
}) {
  return (
    <ul className={cn('space-y-0.5', depth > 0 && 'ml-3 border-l border-[var(--border-subtle)] pl-2')}>
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            onClick={() => onSelect(item)}
            className="w-full cursor-pointer rounded-md px-2.5 py-2.5 text-left text-sm leading-snug text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--accent-primary)] lg:py-1.5 lg:text-xs"
          >
            <span className="line-clamp-2">{item.label}</span>
          </button>
          {item.subitems && item.subitems.length > 0 && (
            <TocTree items={item.subitems} depth={depth + 1} onSelect={onSelect} />
          )}
        </li>
      ))}
    </ul>
  );
}

export function ReaderTocPanel({
  toc,
  highlights,
  tags,
  activeTab,
  onTabChange,
  onSelectToc,
  onSelectHighlight,
  onDeleteHighlight,
}: ReaderTocPanelProps) {
  const t = useTranslations('reader');
  const [selectedTagId, setSelectedTagId] = React.useState<string>('all');

  const filteredHighlights = React.useMemo(() => {
    if (selectedTagId === 'all') return highlights;
    return highlights.filter((h) => h.tags.some((tag) => tag.id === selectedTagId));
  }, [highlights, selectedTagId]);

  return (
    <div className="flex h-full flex-col bg-[var(--bg-surface)]">
      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-[var(--border-subtle)] p-2">
        <button
          type="button"
          onClick={() => onTabChange('toc')}
          className={cn(
            'inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors lg:min-h-0',
            activeTab === 'toc'
              ? 'bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          )}
        >
          <BookMarked className="size-3.5" />
          <span>{t('tocTab')}</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('notes')}
          className={cn(
            'inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors lg:min-h-0',
            activeTab === 'notes'
              ? 'bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-xs'
              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
          )}
        >
          <Highlighter className="size-3.5" />
          <span>
            {t('notesTab')} ({highlights.length})
          </span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === 'toc' ? (
          toc.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--ink-secondary)]">
              {t('emptyToc')}
            </p>
          ) : (
            <TocTree items={toc} onSelect={onSelectToc} />
          )
        ) : (
          <div className="space-y-3">
            {/* Tag Filter Pills */}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedTagId('all')}
                  className={cn(
                    'cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    selectedTagId === 'all'
                      ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                  )}
                >
                  {t('allTags')}
                </button>
                {tags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => setSelectedTagId(tag.id)}
                    className={cn(
                      'cursor-pointer rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      selectedTagId === tag.id
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                    )}
                  >
                    #{tag.name}
                  </button>
                ))}
              </div>
            )}

            {filteredHighlights.length === 0 ? (
              <p className="py-8 text-center text-xs leading-relaxed text-[var(--ink-secondary)]">
                {t('emptyNotes')}
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredHighlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs transition-colors hover:border-[var(--accent-primary)]/40"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectHighlight(hl)}
                      className="w-full cursor-pointer text-left"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                          <span
                            className={cn(
                              'inline-block size-2 rounded-full',
                              SWATCH_DOT[hl.color]
                            )}
                          />
                          <span className="truncate">
                            {hl.chapterTitle || `${Math.round(hl.progressPct * 100)}%`}
                          </span>
                        </span>
                      </div>
                      <blockquote className="line-clamp-4 font-serif text-[13px] leading-relaxed text-[var(--ink-primary)]">
                        “{hl.quoteText}”
                      </blockquote>
                      {hl.noteText && (
                        <p className="mt-2 rounded-md bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                          {hl.noteText}
                        </p>
                      )}
                    </button>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {hl.tags.map((tag) => (
                          <Badge key={tag.id} variant="secondary" className="text-[10px]">
                            #{tag.name}
                          </Badge>
                        ))}
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        title={t('deleteHighlight')}
                        aria-label={t('deleteHighlight')}
                        onClick={() => onDeleteHighlight(hl.id)}
                        className="size-6 opacity-70 hover:text-[var(--badge-failed-fg)] hover:opacity-100"
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
