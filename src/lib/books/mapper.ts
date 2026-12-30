import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Book,
  BookFormat,
  BookSourceType,
  BookStatus,
  IndexStatus,
  Locator,
} from '@/types/domain';

export interface BookRow {
  id: string;
  user_id: string;
  title: string;
  author: string;
  description: string | null;
  cover_path: string | null;
  format: BookFormat;
  source_type: BookSourceType;
  source_external_id: string | null;
  storage_path: string;
  file_size_bytes: number;
  status: BookStatus;
  progress_pct: number;
  last_locator: Locator | null;
  index_status: IndexStatus;
  index_progress: number;
  total_chunks: number;
  metadata: Record<string, unknown> | null;
  last_read_at: string | null;
  created_at: string;
}

export const BOOK_SELECT_COLUMNS =
  'id, user_id, title, author, description, cover_path, format, source_type, source_external_id, storage_path, file_size_bytes, status, progress_pct, last_locator, index_status, index_progress, total_chunks, metadata, last_read_at, created_at';

export function mapBookRow(row: BookRow, coverUrl?: string | null): Book {
  const resolvedCoverUrl =
    coverUrl !== undefined
      ? coverUrl
      : row.cover_path && /^https?:\/\//i.test(row.cover_path)
        ? row.cover_path
        : null;

  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    coverPath: row.cover_path,
    coverUrl: resolvedCoverUrl,
    format: row.format,
    sourceType: row.source_type,
    sourceExternalId: row.source_external_id,
    storagePath: row.storage_path,
    fileSizeBytes: Number(row.file_size_bytes ?? 0),
    status: row.status,
    progressPct: Number(row.progress_pct ?? 0),
    lastLocator: row.last_locator,
    indexStatus: row.index_status,
    indexProgress: Number(row.index_progress ?? 0),
    totalChunks: Number(row.total_chunks ?? 0),
    metadata: row.metadata ?? {},
    lastReadAt: row.last_read_at,
    createdAt: row.created_at,
  };
}

export async function resolveCoverUrls(
  supabase: SupabaseClient,
  rows: BookRow[]
): Promise<Book[]> {
  const storageCoverPaths = rows
    .map((r) => r.cover_path)
    .filter((p): p is string => Boolean(p && !/^https?:\/\//i.test(p)));

  const signedByPath = new Map<string, string>();
  if (storageCoverPaths.length > 0) {
    const { data } = await supabase.storage
      .from('books')
      .createSignedUrls(storageCoverPaths, 3600);

    if (Array.isArray(data)) {
      for (const entry of data) {
        if (entry.path && entry.signedUrl) {
          signedByPath.set(entry.path, entry.signedUrl);
        }
      }
    }
  }

  return rows.map((row) => {
    if (!row.cover_path) {
      return mapBookRow(row, null);
    }
    if (/^https?:\/\//i.test(row.cover_path)) {
      return mapBookRow(row, row.cover_path);
    }
    return mapBookRow(row, signedByPath.get(row.cover_path) ?? null);
  });
}
