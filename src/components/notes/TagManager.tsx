'use client';

import * as React from 'react';
import { Loader2, Plus, Tag as TagIcon, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { Tag } from '@/types/domain';

interface TagManagerProps {
  tags: Tag[];
  selectedTagId: string;
  supabaseConfigured: boolean;
  onSelectTag: (tagId: string) => void;
  onCreated: (tag: Tag) => void;
  onDeleted: (tagId: string) => void;
}

export function TagManager({
  tags,
  selectedTagId,
  supabaseConfigured,
  onSelectTag,
  onCreated,
  onDeleted,
}: TagManagerProps) {
  const t = useTranslations('notes');
  const [name, setName] = React.useState('');
  const [isCreating, setIsCreating] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !supabaseConfigured) return;

    setErrorMessage(null);
    setIsCreating(true);
    try {
      const res = await fetch('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? 'Failed to create tag.');
      }
      onCreated(payload as Tag);
      setName('');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to create tag.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (tagId: string) => {
    const res = await fetch(`/api/tags/${tagId}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedTagId === tagId) {
        onSelectTag('all');
      }
      onDeleted(tagId);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
          <TagIcon className="size-3.5 text-[var(--accent-primary)]" />
          <span>{t('tagsTitle')}</span>
        </div>

        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('newTagPlaceholder')}
            disabled={!supabaseConfigured || isCreating}
            className="h-8 w-44 text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={!supabaseConfigured || isCreating || !name.trim()}
            className="h-8"
          >
            {isCreating ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Plus className="size-3.5" />
            )}
            <span>{t('createTag')}</span>
          </Button>
        </form>
      </div>

      {errorMessage && (
        <p className="text-xs text-[var(--badge-failed-fg)]">{errorMessage}</p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onSelectTag('all')}
          className={cn(
            'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            selectedTagId === 'all'
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:border-[var(--accent-primary)]/50'
          )}
        >
          {t('allHighlights')}
        </button>

        {tags.map((tag) => {
          const active = selectedTagId === tag.id;
          return (
            <div
              key={tag.id}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
              )}
            >
              <button
                type="button"
                onClick={() => onSelectTag(tag.id)}
                className="cursor-pointer"
              >
                #{tag.name}
                {typeof tag.highlightCount === 'number' && (
                  <span className="ml-1 opacity-75">({tag.highlightCount})</span>
                )}
              </button>
              <button
                type="button"
                aria-label={`Delete tag ${tag.name}`}
                onClick={() => void handleDelete(tag.id)}
                className="cursor-pointer rounded-full p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="size-3" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
