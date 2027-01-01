import type { SupabaseClient } from '@supabase/supabase-js';
import { embedSingleText, formatVectorLiteral } from '@/lib/ai/embeddings';
import { AppError } from '@/lib/api/errors';
import type { CitationItem, Locator } from '@/types/domain';

interface BookChunkMatchRow {
  id: string;
  book_id: string;
  book_title: string;
  chapter_title: string;
  content: string;
  progress_pct: number;
  locator: Locator;
  similarity: number;
}

interface LibraryKnowledgeMatchRow {
  id: string;
  source_type: 'chunk' | 'highlight';
  book_id: string;
  book_title: string;
  chapter_title: string;
  content: string;
  locator: Locator;
  similarity: number;
}

/**
 * Retrieves grounded chunks from a single book via PostgreSQL RPC `match_book_chunks`.
 * When `maxProgressPct` is provided, strictly enforces `progress_pct <= maxProgressPct`
 * at the database level (ADR-0004).
 */
export async function retrieveBookCitations(params: {
  supabase: SupabaseClient;
  bookId: string;
  queryText: string;
  matchCount?: number;
  maxProgressPct?: number | null;
}): Promise<CitationItem[]> {
  const embedding = await embedSingleText(params.queryText);
  const vectorLiteral = formatVectorLiteral(embedding);
  const maxProgress =
    typeof params.maxProgressPct === 'number'
      ? Math.min(1, Math.max(0, params.maxProgressPct))
      : null;

  const { data, error } = await params.supabase.rpc('match_book_chunks', {
    query_embedding: vectorLiteral,
    match_count: params.matchCount ?? 8,
    p_book_id: params.bookId,
    p_max_progress: maxProgress,
  });

  if (error) {
    throw new AppError('INTERNAL_ERROR', error.message, 500);
  }

  const rows = ((data ?? []) as BookChunkMatchRow[]).filter(
    (row) => maxProgress === null || Number(row.progress_pct) <= maxProgress
  );

  return rows.map((row) => ({
    id: row.id,
    sourceType: 'chunk',
    bookId: row.book_id,
    bookTitle: row.book_title,
    chapterTitle: row.chapter_title ?? '',
    snippet: row.content.slice(0, 600),
    locator: row.locator,
  }));
}

/**
 * Retrieves grounded passages across all indexed books and user highlights via
 * PostgreSQL RPC `match_library_knowledge`.
 */
export async function retrieveLibraryCitations(params: {
  supabase: SupabaseClient;
  queryText: string;
  matchCount?: number;
}): Promise<CitationItem[]> {
  const embedding = await embedSingleText(params.queryText);
  const vectorLiteral = formatVectorLiteral(embedding);

  const { data, error } = await params.supabase.rpc('match_library_knowledge', {
    query_embedding: vectorLiteral,
    match_count: params.matchCount ?? 10,
  });

  if (error) {
    throw new AppError('INTERNAL_ERROR', error.message, 500);
  }

  return ((data ?? []) as LibraryKnowledgeMatchRow[]).map((row) => ({
    id: row.id,
    sourceType: row.source_type,
    bookId: row.book_id,
    bookTitle: row.book_title,
    chapterTitle: row.chapter_title ?? '',
    snippet: row.content.slice(0, 600),
    locator: row.locator,
  }));
}
