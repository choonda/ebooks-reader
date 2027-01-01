'use client';

import * as React from 'react';
import { Languages, Loader2, MessageSquarePlus, Sparkles, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { ReaderSelectionEvent } from '@/lib/reader/adapter';
import { cn } from '@/lib/utils';
import type { HighlightColor, Tag } from '@/types/domain';

interface SelectionPopoverProps {
  selection: ReaderSelectionEvent | null;
  tags: Tag[];
  isSaving: boolean;
  onCreateHighlight: (payload: {
    color: HighlightColor;
    noteText: string;
    tagIds: string[];
  }) => Promise<void>;
  onQuickAiAction: (mode: 'explain' | 'translate', selectedText: string) => void;
  onDismiss: () => void;
}

const SWATCHES: Array<{ color: HighlightColor; bg: string; label: string }> = [
  { color: 'amber', bg: '#D97706', label: 'Amber' },
  { color: 'sage', bg: '#65A30D', label: 'Sage' },
  { color: 'sky', bg: '#0284C7', label: 'Sky' },
  { color: 'rose', bg: '#E11D48', label: 'Rose' },
];

export function SelectionPopover({
  selection,
  tags,
  isSaving,
  onCreateHighlight,
  onQuickAiAction,
  onDismiss,
}: SelectionPopoverProps) {
  const t = useTranslations('reader');
  const [showNoteEditor, setShowNoteEditor] = React.useState(false);
  const [selectedColor, setSelectedColor] = React.useState<HighlightColor>('amber');
  const [noteText, setNoteText] = React.useState('');
  const [selectedTagIds, setSelectedTagIds] = React.useState<string[]>([]);

  const [isCompactViewport, setIsCompactViewport] = React.useState(false);

  React.useEffect(() => {
    const checkViewport = () => setIsCompactViewport(window.innerWidth < 640);
    checkViewport();
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  React.useEffect(() => {
    setShowNoteEditor(false);
    setSelectedColor('amber');
    setNoteText('');
    setSelectedTagIds([]);
  }, [selection?.text]);

  if (!selection) return null;

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const popoverWidth = showNoteEditor ? 310 : 285;
  const centerX = selection.rect.left + selection.rect.width / 2;
  const left = Math.max(12, Math.min(viewportWidth - popoverWidth - 12, centerX - popoverWidth / 2));
  const top =
    selection.rect.top > 120
      ? selection.rect.top - (showNoteEditor ? 220 : 54)
      : selection.rect.top + selection.rect.height + 10;

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  return (
    <div
      role="dialog"
      aria-label="Selection actions"
      style={
        isCompactViewport
          ? undefined
          : { top: Math.max(60, top), left, width: popoverWidth }
      }
      className={cn(
        'fixed z-50 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 shadow-xl',
        isCompactViewport
          ? 'inset-x-3 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] max-h-[60dvh] overflow-y-auto'
          : ''
      )}
    >
      {/* Compact Top Bar: 4 Swatches + Note + AI Quick Actions */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-2 px-1 sm:gap-1.5">
          {SWATCHES.map(({ color, bg, label }) => (
            <button
              key={color}
              type="button"
              disabled={isSaving}
              title={label}
              aria-label={`Highlight ${label}`}
              onClick={() => {
                if (showNoteEditor) {
                  setSelectedColor(color);
                } else {
                  void onCreateHighlight({ color, noteText: '', tagIds: [] });
                }
              }}
              className={cn(
                'size-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-110 sm:size-5',
                selectedColor === color && showNoteEditor
                  ? 'border-[var(--ink-primary)] scale-110'
                  : 'border-white/70'
              )}
              style={{ backgroundColor: bg }}
            />
          ))}
        </div>

        <div className="h-5 w-px bg-[var(--border-subtle)] sm:h-4" />

        <div className="flex items-center gap-1 sm:gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 text-xs sm:h-7 sm:px-2"
            onClick={() => setShowNoteEditor((prev) => !prev)}
          >
            <MessageSquarePlus className="size-4 sm:size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title={t('selectionAiExplain')}
            className="h-9 px-2.5 text-xs sm:h-7 sm:px-2"
            onClick={() => onQuickAiAction('explain', selection.text)}
          >
            <Sparkles className="size-4 text-[var(--accent-primary)] sm:size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title={t('selectionAiTranslate')}
            className="h-9 px-2.5 text-xs sm:h-7 sm:px-2"
            onClick={() => onQuickAiAction('translate', selection.text)}
          >
            <Languages className="size-4 sm:size-3.5" />
          </Button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="cursor-pointer rounded p-2 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] sm:p-1"
          >
            <X className="size-4 sm:size-3.5" />
          </button>
        </div>
      </div>

      {/* Expandable Note + Tag Editor */}
      {showNoteEditor && (
        <div className="mt-2 space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5">
          <textarea
            rows={3}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder={t('selectionNotePlaceholder')}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-base text-[var(--ink-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] sm:text-xs"
          />

          {tags.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-[var(--ink-secondary)]">
                {t('selectionTagsLabel')}
              </p>
              <div className="flex flex-wrap gap-1">
                {tags.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={cn(
                        'cursor-pointer rounded-full border px-2 py-0.5 text-[11px]',
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                      )}
                    >
                      #{tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDismiss}
              disabled={isSaving}
            >
              {t('selectionCancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={() =>
                void onCreateHighlight({
                  color: selectedColor,
                  noteText: noteText.trim(),
                  tagIds: selectedTagIds,
                })
              }
            >
              {isSaving && <Loader2 className="size-3.5 animate-spin" />}
              <span>{t('selectionSave')}</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
