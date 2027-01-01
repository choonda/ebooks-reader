export type Locale = 'zh' | 'en';

export type ThemeMode = 'light' | 'sepia' | 'dark';

export type FontFamily = 'serif' | 'sans';

export type LayoutMode = 'pure' | 'two-panel' | 'three-panel';

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export type AiProvider = 'gemini' | 'openai' | 'deepseek' | 'openrouter';

export type BookFormat = 'epub' | 'pdf';

export type BookSourceType = 'upload' | 'gutendex' | 'opds';

export type BookStatus = 'want' | 'reading' | 'finished';

export type IndexStatus = 'none' | 'indexing' | 'ready' | 'failed';

export type ConversationScope = 'book' | 'library';

export type MessageRole = 'user' | 'assistant';

export interface Locator {
  type: BookFormat;
  cfi?: string | null;
  page?: number | null;
  chapterTitle?: string | null;
  quote?: string | null;
}

export interface ThemePrefs {
  theme: ThemeMode;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  pdfTintEnabled: boolean;
  layoutMode: LayoutMode;
}

export const DEFAULT_THEME_PREFS: ThemePrefs = {
  theme: 'light',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.75,
  pdfTintEnabled: true,
  layoutMode: 'two-panel',
};

export interface UserSettings {
  locale: Locale;
  themePrefs: ThemePrefs;
  aiProvider: AiProvider;
  aiModel: string;
  customBaseUrl: string | null;
}

export interface UserSettingsResponse extends UserSettings {
  availableProviders: AiProvider[];
}

export interface Book {
  id: string;
  title: string;
  author: string;
  description: string | null;
  coverPath: string | null;
  coverUrl?: string | null;
  format: BookFormat;
  sourceType: BookSourceType;
  sourceExternalId?: string | null;
  storagePath: string;
  fileSizeBytes: number;
  status: BookStatus;
  progressPct: number;
  lastLocator: Locator | null;
  indexStatus: IndexStatus;
  indexProgress: number;
  totalChunks: number;
  metadata?: Record<string, unknown>;
  lastReadAt: string | null;
  createdAt: string;
}

export interface BookChunk {
  id: string;
  bookId: string;
  chunkIndex: number;
  chapterTitle: string;
  content: string;
  progressPct: number;
  locator: Locator;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  highlightCount?: number;
}

export interface Highlight {
  id: string;
  bookId: string;
  bookTitle?: string;
  color: HighlightColor;
  quoteText: string;
  noteText: string;
  chapterTitle: string;
  locator: Locator;
  progressPct: number;
  tags: Tag[];
  createdAt: string;
}

export interface CitationItem {
  id: string;
  sourceType: 'chunk' | 'highlight';
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  snippet: string;
  locator: Locator;
}

export interface Conversation {
  id: string;
  scope: ConversationScope;
  bookId: string | null;
  title: string;
  updatedAt: string;
}

export interface AiMessage {
  id: string;
  role: MessageRole;
  content: string;
  citations: CitationItem[];
  createdAt: string;
}

export type FeedLanguage = 'zh' | 'en';

export type FeedSourceType = 'hn' | 'rss';

export type WishlistStatus = 'want' | 'acquired';

export type WishlistSource = 'ai' | 'manual';

export interface DiscoverFeedSource {
  id: string;
  presetKey: string | null;
  name: string;
  sourceType: FeedSourceType;
  url: string;
  language: FeedLanguage;
  category: string;
  enabled: boolean;
  isBuiltin: boolean;
}

export interface DiscoverFeedItem {
  id: string;
  title: string;
  url: string;
  summary: string | null;
  sourceId: string;
  sourceName: string;
  language: FeedLanguage;
  category: string;
  publishedAt: string | null;
  discussionUrl: string | null;
  score: number | null;
  bookmarked: boolean;
  bookmarkId: string | null;
}

export interface DiscoverBookmark {
  id: string;
  url: string;
  title: string;
  summary: string | null;
  sourceName: string;
  language: FeedLanguage;
  discussionUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface DiscoverDigestHighlight {
  title: string;
  takeaway: string;
  url: string;
  sourceName: string;
  language: FeedLanguage;
}

export interface DiscoverDigest {
  id: string;
  digestDate: string;
  locale: Locale;
  summaryMarkdown: string;
  highlights: DiscoverDigestHighlight[];
  sourceCount: number;
  updatedAt: string;
}

export interface AiBookPick {
  title: string;
  author: string;
  reason: string;
  tags: string[];
  description: string | null;
  coverUrl: string | null;
  isbn: string | null;
  verified: boolean;
}

export interface WishlistItem {
  id: string;
  title: string;
  author: string;
  description: string | null;
  coverUrl: string | null;
  isbn: string | null;
  reason: string;
  tags: string[];
  status: WishlistStatus;
  source: WishlistSource;
  createdAt: string;
}

export interface MetadataCandidate {
  provider: 'google_books' | 'open_library';
  title: string;
  author: string;
  description?: string | null;
  coverUrl?: string | null;
  isbn?: string | null;
}

export interface SearchResult {
  id: string;
  sourceType: 'chunk' | 'highlight';
  bookId: string;
  bookTitle: string;
  chapterTitle: string;
  snippet: string;
  locator: Locator;
}

export interface ReadingHeatmapDay {
  date: string;
  seconds: number;
}

export interface ActiveBookStat {
  id: string;
  title: string;
  author: string;
  progressPct: number;
  format: BookFormat;
}

export interface ReadingStats {
  todaySeconds: number;
  weekSeconds: number;
  monthSeconds: number;
  totalSeconds: number;
  statusCounts: {
    want: number;
    reading: number;
    finished: number;
  };
  highlightCount: number;
  activeBooks?: ActiveBookStat[];
  heatmap: ReadingHeatmapDay[];
}

export interface EnvReadiness {
  supabase: boolean;
  gemini: boolean;
  allowlist: boolean;
  providers: AiProvider[];
  missingKeys: string[];
}
