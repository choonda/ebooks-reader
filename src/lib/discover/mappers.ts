import type {
  DiscoverBookmark,
  DiscoverDigest,
  DiscoverDigestHighlight,
  FeedLanguage,
  Locale,
  WishlistItem,
  WishlistSource,
  WishlistStatus,
} from '@/types/domain';

export interface DiscoverBookmarkRow {
  id: string;
  user_id: string;
  url: string;
  title: string;
  summary: string | null;
  source_name: string;
  language: FeedLanguage;
  discussion_url: string | null;
  published_at: string | null;
  created_at: string;
}

export const DISCOVER_BOOKMARK_SELECT =
  'id, user_id, url, title, summary, source_name, language, discussion_url, published_at, created_at';

export function mapDiscoverBookmarkRow(row: DiscoverBookmarkRow): DiscoverBookmark {
  return {
    id: row.id,
    url: row.url,
    title: row.title,
    summary: row.summary,
    sourceName: row.source_name,
    language: row.language,
    discussionUrl: row.discussion_url,
    publishedAt: row.published_at,
    createdAt: row.created_at,
  };
}

export interface DiscoverDigestRow {
  id: string;
  user_id: string;
  digest_date: string;
  locale: Locale;
  summary_markdown: string;
  highlights: unknown;
  source_count: number;
  created_at: string;
  updated_at: string;
}

export const DISCOVER_DIGEST_SELECT =
  'id, user_id, digest_date, locale, summary_markdown, highlights, source_count, created_at, updated_at';

export function mapDiscoverDigestRow(row: DiscoverDigestRow): DiscoverDigest {
  const highlights = Array.isArray(row.highlights)
    ? (row.highlights as DiscoverDigestHighlight[])
    : [];

  return {
    id: row.id,
    digestDate: row.digest_date,
    locale: row.locale,
    summaryMarkdown: row.summary_markdown,
    highlights,
    sourceCount: row.source_count,
    updatedAt: row.updated_at,
  };
}

export interface WishlistItemRow {
  id: string;
  user_id: string;
  title: string;
  author: string;
  description: string | null;
  cover_url: string | null;
  isbn: string | null;
  reason: string;
  tags: string[] | null;
  status: WishlistStatus;
  source: WishlistSource;
  created_at: string;
  updated_at: string;
}

export const WISHLIST_ITEM_SELECT =
  'id, user_id, title, author, description, cover_url, isbn, reason, tags, status, source, created_at, updated_at';

export function mapWishlistItemRow(row: WishlistItemRow): WishlistItem {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    coverUrl: row.cover_url,
    isbn: row.isbn,
    reason: row.reason,
    tags: Array.isArray(row.tags) ? row.tags : [],
    status: row.status,
    source: row.source,
    createdAt: row.created_at,
  };
}
