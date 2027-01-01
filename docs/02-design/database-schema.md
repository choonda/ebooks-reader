# Database Schema & Data Dictionary — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-02-DB` |
| **Version** | `1.1.0` |
| **Engine** | Supabase PostgreSQL 15+ with `pgvector` (`vector`) and `pgcrypto` |
| **Migration Files** | `supabase/migrations/0001_initial_schema.sql`, `0002_reading_session_heartbeat_rpc.sql`, `0003_discover_feed_and_wishlist.sql` |

---

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    AUTH_USERS ||--o| USER_SETTINGS : "has preferences"
    AUTH_USERS ||--o{ BOOKS : "owns"
    AUTH_USERS ||--o{ TAGS : "owns"
    AUTH_USERS ||--o{ AI_CONVERSATIONS : "owns"
    AUTH_USERS ||--o{ DISCOVER_FEED_SOURCES : "subscribes to"
    AUTH_USERS ||--o{ DISCOVER_BOOKMARKS : "bookmarks"
    AUTH_USERS ||--o{ DISCOVER_DIGESTS : "caches daily digest"
    AUTH_USERS ||--o{ WISHLIST_ITEMS : "tracks want-to-read"
    BOOKS ||--o{ BOOK_CHUNKS : "indexed into"
    BOOKS ||--o{ HIGHLIGHTS : "annotated with"
    BOOKS ||--o{ READING_SESSIONS : "tracked by"
    BOOKS ||--o{ AI_CONVERSATIONS : "scoped to"
    HIGHLIGHTS ||--o{ HIGHLIGHT_TAGS : "tagged via"
    TAGS ||--o{ HIGHLIGHT_TAGS : "applied in"
    AI_CONVERSATIONS ||--o{ AI_MESSAGES : "contains"

    USER_SETTINGS {
        uuid user_id PK
        text locale
        jsonb theme_prefs
        text ai_provider
        text ai_model
    }
    BOOKS {
        uuid id PK
        uuid user_id FK
        text title
        text author
        text format
        text status
        float4 progress_pct
        jsonb last_locator
        text index_status
        int index_progress
    }
    BOOK_CHUNKS {
        uuid id PK
        uuid user_id FK
        uuid book_id FK
        int chunk_index
        text chapter_title
        text content
        float4 progress_pct
        jsonb locator
        vector embedding
    }
    HIGHLIGHTS {
        uuid id PK
        uuid user_id FK
        uuid book_id FK
        text color
        text quote_text
        text note_text
        float4 progress_pct
        jsonb locator
        vector embedding
    }
    TAGS {
        uuid id PK
        uuid user_id FK
        text name
        text color
    }
    HIGHLIGHT_TAGS {
        uuid highlight_id PK
        uuid tag_id PK
        uuid user_id FK
    }
    AI_CONVERSATIONS {
        uuid id PK
        uuid user_id FK
        text scope
        uuid book_id FK
        text title
    }
    AI_MESSAGES {
        uuid id PK
        uuid user_id FK
        uuid conversation_id FK
        text role
        text content
        jsonb citations
    }
    READING_SESSIONS {
        uuid id PK
        uuid user_id FK
        uuid book_id FK
        date session_date
        int duration_seconds
    }
    DISCOVER_FEED_SOURCES {
        uuid id PK
        uuid user_id FK
        text preset_key
        text name
        text source_type
        text url
        text language
        boolean enabled
        boolean is_builtin
    }
    DISCOVER_BOOKMARKS {
        uuid id PK
        uuid user_id FK
        text url
        text title
        text source_name
        text language
    }
    DISCOVER_DIGESTS {
        uuid id PK
        uuid user_id FK
        date digest_date
        text locale
        text summary_markdown
        jsonb highlights
    }
    WISHLIST_ITEMS {
        uuid id PK
        uuid user_id FK
        text title
        text author
        text status
        text source
    }
```

---

## 2. Universal Row-Level Security (RLS) Policy

Every table below enables `ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;` and enforces:
- `SELECT / INSERT / UPDATE / DELETE` allowed ONLY when `auth.uid() = user_id`.
- For join/child tables (`book_chunks`, `highlights`, `highlight_tags`, `ai_messages`, `reading_sessions`), `WITH CHECK` also ensures the referenced parent belongs to `auth.uid()`.

---

## 3. Complete Data Dictionary

### 3.1 `user_settings`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `user_id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `locale` | `text` | `NOT NULL DEFAULT 'zh' CHECK (locale IN ('zh', 'en'))` | Active UI language |
| `theme_prefs` | `jsonb` | `NOT NULL DEFAULT '{"theme":"light","fontFamily":"serif","fontSize":18,"lineHeight":1.75,"pdfTintEnabled":true,"layoutMode":"two-panel"}'` | Reader typography, theme & layout defaults |
| `ai_provider` | `text` | `NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini','openai','deepseek','openrouter'))` | Active chat/summary LLM provider |
| `ai_model` | `text` | `NOT NULL DEFAULT 'gemini-2.5-flash'` | Active chat/summary model identifier |
| `custom_base_url` | `text` | `NULL` | Optional OpenAI-compatible base URL |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last modification timestamp |

### 3.2 `books`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique book identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `title` | `text` | `NOT NULL` | Book title |
| `author` | `text` | `NOT NULL DEFAULT 'Unknown'` | Primary author(s) |
| `description` | `text` | `NULL` | Synopsis / description |
| `cover_path` | `text` | `NULL` | Storage path `{user_id}/{book_id}/cover.*` or external URL |
| `format` | `text` | `NOT NULL CHECK (format IN ('epub', 'pdf'))` | File format |
| `source_type` | `text` | `NOT NULL DEFAULT 'upload' CHECK (source_type IN ('upload','gutendex','opds'))` | Ingestion origin (`'upload'` for all new books; legacy `'gutendex'`/`'opds'` values retained in constraint only for backward compatibility with existing rows) |
| `source_external_id` | `text` | `NULL` | Optional external source identifier (legacy/unused for new uploads) |
| `storage_path` | `text` | `NOT NULL` | Supabase Storage object path `{user_id}/{book_id}/original.{epub\|pdf}` |
| `file_size_bytes` | `bigint` | `NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0)` | Raw file size in bytes |
| `status` | `text` | `NOT NULL DEFAULT 'want' CHECK (status IN ('want','reading','finished'))` | Bookshelf reading status |
| `progress_pct` | `real` | `NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 1)` | Normalized reading progress (`0.0` to `1.0`) |
| `last_locator` | `jsonb` | `NULL` | Last reading position (`Locator` JSON) |
| `index_status` | `text` | `NOT NULL DEFAULT 'none' CHECK (index_status IN ('none','indexing','ready','failed'))` | On-demand RAG indexing status |
| `index_progress` | `integer` | `NOT NULL DEFAULT 0 CHECK (index_progress >= 0 AND index_progress <= 100)` | Indexing percentage (`0`–`100`) |
| `total_chunks` | `integer` | `NOT NULL DEFAULT 0` | Total expected chunks during indexing |
| `metadata` | `jsonb` | `NOT NULL DEFAULT '{}'` | Extra metadata (ISBN, language, publisher, pageCount, toc) |
| `last_read_at` | `timestamptz` | `NULL` | Timestamp of most recent reading activity |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last update timestamp |

**Indexes:**
- `idx_books_user_status ON books(user_id, status, last_read_at DESC NULLS LAST)`
- `idx_books_user_index_status ON books(user_id, index_status)`

### 3.3 `book_chunks`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Chunk identifier (referenced by `[cite:<id>]`) |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `book_id` | `uuid` | `NOT NULL REFERENCES books(id) ON DELETE CASCADE` | Parent book |
| `chunk_index` | `integer` | `NOT NULL CHECK (chunk_index >= 0)` | Sequential 0-based order in book |
| `chapter_title` | `text` | `NOT NULL DEFAULT ''` | Chapter or section title |
| `content` | `text` | `NOT NULL` | Extracted plain text (500–800 chars) |
| `progress_pct` | `real` | `NOT NULL CHECK (progress_pct >= 0 AND progress_pct <= 1)` | Normalized position used for spoiler-free filtering |
| `locator` | `jsonb` | `NOT NULL` | Exact jump-back coordinate (`Locator` JSON) |
| `embedding` | `vector(768)` | `NOT NULL` | 768-dim Gemini embedding vector |
| `fts` | `tsvector` | `GENERATED ALWAYS AS (to_tsvector('simple', coalesce(chapter_title,'') || ' ' || content)) STORED` | Full-text search vector (`simple` config supports CJK + Latin tokenization cleanly) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Indexes & Constraints:**
- `UNIQUE (book_id, chunk_index)` (idempotent resumable batch upsert)
- `idx_book_chunks_spoiler ON book_chunks(book_id, progress_pct)`
- `idx_book_chunks_fts ON book_chunks USING GIN (fts)`
- `idx_book_chunks_embedding ON book_chunks USING hnsw (embedding vector_cosine_ops)`

### 3.4 `highlights`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Highlight identifier (also citable via `[cite:<id>]`) |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `book_id` | `uuid` | `NOT NULL REFERENCES books(id) ON DELETE CASCADE` | Parent book |
| `color` | `text` | `NOT NULL DEFAULT 'amber' CHECK (color IN ('amber','sage','sky','rose'))` | Highlight swatch color |
| `quote_text` | `text` | `NOT NULL` | Highlighted passage text |
| `note_text` | `text` | `NOT NULL DEFAULT ''` | Optional user annotation |
| `chapter_title` | `text` | `NOT NULL DEFAULT ''` | Chapter or page label |
| `locator` | `jsonb` | `NOT NULL` | Exact jump-back coordinate (`Locator` JSON) |
| `progress_pct` | `real` | `NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 1)` | Normalized position in book |
| `embedding` | `vector(768)` | `NULL` | 768-dim embedding of `quote_text + note_text` for cross-library RAG |
| `fts` | `tsvector` | `GENERATED ALWAYS AS (to_tsvector('simple', quote_text || ' ' || note_text)) STORED` | Full-text search vector |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last update timestamp |

**Indexes:**
- `idx_highlights_user_book ON highlights(user_id, book_id, progress_pct)`
- `idx_highlights_fts ON highlights USING GIN (fts)`
- `idx_highlights_embedding ON highlights USING hnsw (embedding vector_cosine_ops)`

### 3.5 `tags`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Tag identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `name` | `text` | `NOT NULL` | Tag display name |
| `color` | `text` | `NOT NULL DEFAULT 'stone'` | Tag badge color token |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Constraints:** `UNIQUE (user_id, name)`

### 3.6 `highlight_tags`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `highlight_id` | `uuid` | `NOT NULL REFERENCES highlights(id) ON DELETE CASCADE` | Highlight FK |
| `tag_id` | `uuid` | `NOT NULL REFERENCES tags(id) ON DELETE CASCADE` | Tag FK |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID (for direct RLS) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Primary Key:** `PRIMARY KEY (highlight_id, tag_id)`

### 3.7 `ai_conversations`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Conversation identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `scope` | `text` | `NOT NULL CHECK (scope IN ('book','library'))` | Single-book or cross-library scope |
| `book_id` | `uuid` | `NULL REFERENCES books(id) ON DELETE CASCADE` | Required when `scope = 'book'`, `NULL` when `'library'` |
| `title` | `text` | `NOT NULL DEFAULT 'New Conversation'` | Display title |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last message timestamp |

**Indexes:** `idx_ai_conversations_user_scope ON ai_conversations(user_id, scope, book_id, updated_at DESC)`

### 3.8 `ai_messages`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Message identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `conversation_id` | `uuid` | `NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE` | Parent conversation |
| `role` | `text` | `NOT NULL CHECK (role IN ('user','assistant'))` | Message author role |
| `content` | `text` | `NOT NULL` | Markdown text containing `[cite:<id>]` tokens |
| `citations` | `jsonb` | `NOT NULL DEFAULT '[]'` | Array of resolved `CitationItem` objects (`id`, `sourceType`, `bookId`, `bookTitle`, `chapterTitle`, `snippet`, `locator`) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Indexes:** `idx_ai_messages_conv ON ai_messages(conversation_id, created_at ASC)`

### 3.9 `reading_sessions`
| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Session row identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `book_id` | `uuid` | `NOT NULL REFERENCES books(id) ON DELETE CASCADE` | Book read during session |
| `session_date` | `date` | `NOT NULL` | User local calendar date (`YYYY-MM-DD`) |
| `duration_seconds` | `integer` | `NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0)` | Accumulated active reading seconds |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last heartbeat timestamp |

**Constraints & Indexes:**
- `UNIQUE (user_id, book_id, session_date)` (atomic upsert via `ON CONFLICT DO UPDATE SET duration_seconds = reading_sessions.duration_seconds + EXCLUDED.duration_seconds`)
- `idx_reading_sessions_heatmap ON reading_sessions(user_id, session_date DESC)`

### 3.10 `discover_feed_sources` *(added in `0003_discover_feed_and_wishlist.sql`)*
Stores user-enabled/disabled overrides for built-in tech feeds and user-added custom RSS/Atom subscriptions (completely separate from `books`).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Feed source identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `preset_key` | `text` | `NULL` | Built-in preset key (`'hacker_news'`, `'the_verge'`, `'ars_technica'`, `'openai_blog'`, `'sspai'`, `'ruanyifeng'`, `'36kr'`) or `NULL` for custom feeds |
| `name` | `text` | `NOT NULL` | Display name of the feed |
| `source_type` | `text` | `NOT NULL DEFAULT 'rss' CHECK (source_type IN ('hn','rss'))` | Upstream protocol (`hn` Firebase API or `rss`/Atom XML) |
| `url` | `text` | `NOT NULL` | Public HTTP/HTTPS feed URL (validated by SSRF guard) |
| `language` | `text` | `NOT NULL DEFAULT 'en' CHECK (language IN ('zh','en'))` | Primary language of the feed |
| `category` | `text` | `NOT NULL DEFAULT 'tech'` | Topic category badge (e.g. `tech`, `ai`, `dev`, `product`) |
| `enabled` | `boolean` | `NOT NULL DEFAULT true` | Whether the feed is included in live aggregation |
| `is_builtin` | `boolean` | `NOT NULL DEFAULT false` | Built-in presets can be toggled off but not deleted |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last update timestamp |

**Constraints & Indexes:**
- `UNIQUE (user_id, url)`
- `idx_discover_feed_sources_user ON discover_feed_sources(user_id, enabled, created_at ASC)`

### 3.11 `discover_bookmarks` *(added in `0003_discover_feed_and_wishlist.sql`)*
Independent news/article bookmarks inside `/discover` (strictly separated from `books` / Bookshelf).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Bookmark identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `url` | `text` | `NOT NULL` | Canonical external article URL |
| `title` | `text` | `NOT NULL` | Article headline |
| `summary` | `text` | `NULL` | Short excerpt / RSS description |
| `source_name` | `text` | `NOT NULL` | Source display name (e.g. `Hacker News`, `少数派`) |
| `language` | `text` | `NOT NULL DEFAULT 'en' CHECK (language IN ('zh','en'))` | Article language |
| `discussion_url` | `text` | `NULL` | Optional discussion URL (e.g. HN comments link) |
| `published_at` | `timestamptz` | `NULL` | Original publication timestamp |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Bookmarked timestamp |

**Constraints & Indexes:**
- `UNIQUE (user_id, url)`
- `idx_discover_bookmarks_user ON discover_bookmarks(user_id, created_at DESC)`

### 3.12 `discover_digests` *(added in `0003_discover_feed_and_wishlist.sql`)*
Caches on-demand AI Daily Digests per user, calendar date, and UI locale so repeat visits on the same day incur zero extra LLM calls.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Digest row identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `digest_date` | `date` | `NOT NULL` | Calendar date (`YYYY-MM-DD`) |
| `locale` | `text` | `NOT NULL CHECK (locale IN ('zh','en'))` | Output language matching user locale |
| `summary_markdown` | `text` | `NOT NULL` | Concise executive overview paragraph |
| `highlights` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` | Array of `{ title, takeaway, url, sourceName, language }` (5–8 items) |
| `source_count` | `integer` | `NOT NULL DEFAULT 0 CHECK (source_count >= 0)` | Number of headlines synthesized |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | First generation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Latest regeneration timestamp |

**Constraints & Indexes:**
- `UNIQUE (user_id, digest_date, locale)`

### 3.13 `wishlist_items` *(added in `0003_discover_feed_and_wishlist.sql`)*
Independent "Want-to-Read" book tracker populated via AI Book Picks or manual Google Books / Open Library search (strictly separate from owned files in `books`).

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Wishlist entry identifier |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | Owner user ID |
| `title` | `text` | `NOT NULL` | Book title |
| `author` | `text` | `NOT NULL DEFAULT 'Unknown'` | Author(s) |
| `description` | `text` | `NULL` | Verified synopsis (from Google Books / Open Library or user) |
| `cover_url` | `text` | `NULL` | External cover thumbnail URL |
| `isbn` | `text` | `NULL` | Verified ISBN-13 or ISBN-10 |
| `reason` | `text` | `NOT NULL DEFAULT ''` | AI recommendation pitch or user note |
| `tags` | `text[]` | `NOT NULL DEFAULT '{}'::text[]` | Topic tags (e.g. `['AI', 'System Design']`) |
| `status` | `text` | `NOT NULL DEFAULT 'want' CHECK (status IN ('want','acquired'))` | Acquisition status |
| `source` | `text` | `NOT NULL DEFAULT 'ai' CHECK (source IN ('ai','manual'))` | How the item was added |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Last update timestamp |

**Indexes:**
- `idx_wishlist_items_user_status ON wishlist_items(user_id, status, created_at DESC)`

---

## 4. PostgreSQL RPC Functions (SECURITY INVOKER)

All RPCs run with `SECURITY INVOKER` so caller RLS applies automatically:

1. **`match_book_chunks(query_embedding vector(768), match_count int, p_book_id uuid, p_max_progress real DEFAULT NULL)`**
   - Returns `(id, book_id, book_title, chapter_title, content, progress_pct, locator, similarity)`.
   - Filters `bc.book_id = p_book_id` and `AND (p_max_progress IS NULL OR bc.progress_pct <= p_max_progress)`.
   - Ordered by `bc.embedding <=> query_embedding ASC LIMIT match_count`.
2. **`match_library_knowledge(query_embedding vector(768), match_count int)`**
   - Unions top matches from `book_chunks` (joined with `books` where `books.index_status = 'ready'`) and `highlights` (where `highlights.embedding IS NOT NULL`).
   - Returns `(id, source_type, book_id, book_title, chapter_title, content, locator, similarity)` ordered by similarity descending.
3. **`search_library_fts(p_query text, p_limit int DEFAULT 30, p_book_id uuid DEFAULT NULL)`**
   - Uses `websearch_to_tsquery('simple', p_query)` plus `ILIKE` fallback for CJK substrings (so Chinese queries match reliably even without spaces) across `book_chunks` and `highlights`.
4. **`increment_reading_session(p_book_id uuid, p_session_date date, p_delta_seconds integer)`** *(added in `0002_reading_session_heartbeat_rpc.sql`)*
   - Atomically upserts `(auth.uid(), p_book_id, p_session_date)` incrementing `duration_seconds` by `p_delta_seconds` (`1..120`) and returns the updated daily total.

---

## 5. Non-Relational Storage Schema (Supabase Storage)

- **Bucket:** `books` (`public = false`, max object size `104857600` bytes / 100 MB).
- **Object Key Convention:**
  - Original file: `{user_id}/{book_id}/original.epub` or `{user_id}/{book_id}/original.pdf`
  - Cover thumbnail: `{user_id}/{book_id}/cover.jpg` (or `.png` / `.webp`)
- **Storage RLS Policy:** `(storage.foldername(name))[1] = auth.uid()::text`.
- **Invalidation / Cleanup:** Deleting a book via `DELETE /api/books/{bookId}` removes both Storage objects (`original.*`, `cover.*`) and deletes the `books` row (cascading to `book_chunks`, `highlights`, `reading_sessions`, and book-scoped `ai_conversations`).
