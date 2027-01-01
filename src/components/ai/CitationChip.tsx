'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, Highlighter } from 'lucide-react';
import { formatCitationChipLabel } from '@/lib/ai/citations';
import { buildReaderJumpUrl } from '@/lib/reader/locator';
import type { CitationItem } from '@/types/domain';

interface CitationChipProps {
  citation: CitationItem;
  displayIndex?: number;
  onSelect?: (citation: CitationItem) => void;
}

export function CitationChip({
  citation,
  displayIndex,
  onSelect,
}: CitationChipProps) {
  const label = formatCitationChipLabel(citation);
  const title = `${citation.bookTitle}${citation.chapterTitle ? ` · ${citation.chapterTitle}` : ''}\n${citation.snippet.slice(0, 180)}`;

  const inner = (
    <>
      {citation.sourceType === 'highlight' ? (
        <Highlighter className="size-3 shrink-0" />
      ) : (
        <BookOpen className="size-3 shrink-0" />
      )}
      {displayIndex !== undefined && (
        <span className="font-semibold opacity-80">{displayIndex}</span>
      )}
      <span className="max-w-[180px] truncate">{label}</span>
    </>
  );

  const chipClasses =
    'mx-0.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--accent-primary)]/35 bg-[var(--hl-amber-bg)] px-2 py-0.5 align-baseline text-[11px] font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-primary-foreground)]';

  if (onSelect) {
    return (
      <button
        type="button"
        title={title}
        onClick={() => onSelect(citation)}
        className={chipClasses}
      >
        {inner}
      </button>
    );
  }

  let href = `/read/${citation.bookId}`;
  try {
    href = buildReaderJumpUrl(citation.bookId, citation.locator);
  } catch {
    // fallback to book root
  }

  return (
    <Link href={href} title={title} className={chipClasses}>
      {inner}
    </Link>
  );
}
