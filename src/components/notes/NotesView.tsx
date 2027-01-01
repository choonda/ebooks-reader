'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Highlighter } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { GlobalSearchBar } from '@/components/notes/GlobalSearchBar';
import { HighlightCard } from '@/components/notes/HighlightCard';
import { TagManager } from '@/components/notes/TagManager';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { Highlight, HighlightColor, Tag } from '@/types/domain';

interface NotesViewProps {
  initialHighlights: Highlight[];
  initialTags: Tag[];
  supabaseConfigured: boolean;
}

export function NotesView({
  initialHighlights,
  initialTags,
  supabaseConfigured,
}: NotesViewProps) {
  const t = useTranslations('notes');

  const [highlights, setHighlights] = React.useState<Highlight[]>(initialHighlights);
  const [tags, setTags] = React.useState<Tag[]>(initialTags);
  const [selectedTagId, setSelectedTagId] = React.useState<string>('all');
  const [selectedColor, setSelectedColor] = React.useState<'all' | HighlightColor>('all');

  const filteredHighlights = React.useMemo(() => {
    return highlights.filter((hl) => {
      if (selectedColor !== 'all' && hl.color !== selectedColor) return false;
      if (
        selectedTagId !== 'all' &&
        !hl.tags.some((tag) => tag.id === selectedTagId)
      ) {
        return false;
      }
      return true;
    });
  }, [highlights, selectedColor, selectedTagId]);

  const handleUpdatedHighlight = (updated: Highlight) => {
    setHighlights((prev) => prev.map((h) => (h.id === updated.id ? updated : h)));
  };

  const handleDeletedHighlight = (highlightId: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== highlightId));
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t('title')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
          {t('subtitle')}
        </p>
      </div>

      {/* Cross-Book PostgreSQL FTS Search */}
      <GlobalSearchBar supabaseConfigured={supabaseConfigured} />

      {/* Tag Manager & Filter Pills */}
      <TagManager
        tags={tags}
        selectedTagId={selectedTagId}
        supabaseConfigured={supabaseConfigured}
        onSelectTag={setSelectedTagId}
        onCreated={(tag) => setTags((prev) => [...prev, tag])}
        onDeleted={(tagId) => {
          setTags((prev) => prev.filter((tg) => tg.id !== tagId));
          setHighlights((prev) =>
            prev.map((h) => ({
              ...h,
              tags: h.tags.filter((tg) => tg.id !== tagId),
            }))
          );
        }}
      />

      {/* Color Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { value: 'all', label: t('filterColorAll') },
            { value: 'amber', label: t('colorAmber') },
            { value: 'sage', label: t('colorSage') },
            { value: 'sky', label: t('colorSky') },
            { value: 'rose', label: t('colorRose') },
          ] as Array<{ value: 'all' | HighlightColor; label: string }>
        ).map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setSelectedColor(item.value)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selectedColor === item.value
                ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Highlights Feed */}
      {filteredHighlights.length === 0 ? (
        <Card className="border-dashed bg-[var(--bg-elevated)]">
          <CardContent className="flex flex-col items-center px-6 py-14 text-center">
            <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]">
              <Highlighter className="size-6" />
            </div>
            <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
              {t('emptyTitle')}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[var(--ink-secondary)]">
              {t('emptyDesc')}
            </p>
            <Button asChild variant="outline" size="sm" className="mt-5">
              <Link href="/library">
                <BookOpen className="size-4" />
                <span>{t('openLibrary')}</span>
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredHighlights.map((hl) => (
            <HighlightCard
              key={hl.id}
              highlight={hl}
              allTags={tags}
              onUpdated={handleUpdatedHighlight}
              onDeleted={handleDeletedHighlight}
            />
          ))}
        </div>
      )}
    </div>
  );
}
