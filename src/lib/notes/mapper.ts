import type { Highlight, HighlightColor, Locator, Tag } from '@/types/domain';

export interface TagRow {
  id: string;
  name: string;
  color: string;
}

export interface HighlightRow {
  id: string;
  book_id: string;
  color: HighlightColor;
  quote_text: string;
  note_text: string;
  chapter_title: string;
  locator: Locator;
  progress_pct: number;
  created_at: string;
  books?: { title: string } | Array<{ title: string }> | null;
  highlight_tags?: Array<{
    tag_id: string;
    tags?: TagRow | TagRow[] | null;
  }> | null;
}

export const HIGHLIGHT_SELECT_COLUMNS =
  'id, book_id, color, quote_text, note_text, chapter_title, locator, progress_pct, created_at, books(title), highlight_tags(tag_id, tags(id, name, color))';

export function mapHighlightRow(row: HighlightRow): Highlight {
  const bookObj = Array.isArray(row.books) ? row.books[0] : row.books;
  const tags: Tag[] = [];

  for (const link of row.highlight_tags ?? []) {
    const tagObj = Array.isArray(link.tags) ? link.tags[0] : link.tags;
    if (tagObj) {
      tags.push({
        id: tagObj.id,
        name: tagObj.name,
        color: tagObj.color,
      });
    }
  }

  return {
    id: row.id,
    bookId: row.book_id,
    bookTitle: bookObj?.title ?? undefined,
    color: row.color,
    quoteText: row.quote_text,
    noteText: row.note_text ?? '',
    chapterTitle: row.chapter_title ?? '',
    locator: row.locator,
    progressPct: Number(row.progress_pct ?? 0),
    tags,
    createdAt: row.created_at,
  };
}
