# API Contract — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-02-API` |
| **Version** | `1.1.0` |
| **Base URL** | `/api` (same-origin Next.js App Router Route Handlers) |
| **Machine Spec** | [`openapi.yaml`](./openapi.yaml) |

---

## 1. Authentication & Headers

- **Auth Mechanism:** Supabase Auth HTTP-only session cookies managed by `@supabase/ssr`.
- **Unauthenticated Endpoints:** Only `GET /api/health`.
- **Allowlist Enforcement:** All authenticated endpoints reject any session whose email is not in `ALLOWED_EMAILS` (when set) with `403 FORBIDDEN`.
- **Content Types:** `application/json` for standard REST requests/responses; `text/event-stream` for streaming AI endpoints (`/api/ai/chat`, `/api/ai/explain`, `/api/ai/summarize`, `/api/ai/catch-up`).

---

## 2. Standard Error Envelope

All `4xx` and `5xx` responses return a consistent JSON structure:

```json
{
  "error": {
    "code": "SSRF_BLOCKED",
    "message": "External URL resolves to a disallowed private network address.",
    "details": {
      "field": "url"
    }
  }
}
```

### Standard Error Codes

| HTTP Status | Error Code | Trigger Condition |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | `zod` schema validation failure on query or JSON body |
| `400` | `UNSUPPORTED_FORMAT` | File is not `.epub` or `.pdf` |
| `400` | `FILE_TOO_LARGE` | File exceeds 100 MB limit |
| `400` | `SSRF_BLOCKED` | Custom RSS feed URL targets private/loopback/invalid host |
| `400` | `EMPTY_TEXT_LAYER` | Indexed PDF contains zero extractable characters (scanned PDF) |
| `401` | `UNAUTHORIZED` | Missing or expired Supabase Auth session |
| `403` | `FORBIDDEN` | Authenticated email not in `ALLOWED_EMAILS` or RLS denied |
| `404` | `NOT_FOUND` | Book, highlight, tag, or conversation does not exist for current user |
| `409` | `CONFLICT` | Duplicate tag name or concurrent indexing conflict |
| `429` | `UPSTREAM_RATE_LIMIT` | Upstream Gemini/LLM or external feed/metadata provider returned HTTP 429 |
| `502` | `UPSTREAM_ERROR` | RSS/HN feed, Google Books, Open Library, or LLM provider error |
| `503` | `SERVICE_UNCONFIGURED` | Missing required Supabase or AI provider API key in server env |

---

## 3. Shared Data Objects

### `Locator` JSON Schema
```json
{
  "type": "epub",
  "cfi": "epubcfi(/6/14!/4/2/1:0)",
  "page": null,
  "chapterTitle": "Chapter 3: Deep Work",
  "quote": "The ability to perform deep work is becoming increasingly rare..."
}
```
*(For PDFs: `"type": "pdf"`, `"page": 42`, `"cfi": null`.)*

---

## 4. Endpoint Reference

### 4.1 System
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns `{ ok, configured: { supabase, gemini, providers } }` |

### 4.2 Books & Ingestion
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/books` | List books with optional filters (`status`, `format`, `indexStatus`, `sort`, `q`) |
| `POST` | `/api/books/upload-url` | Request Supabase Storage signed upload URL for `.epub`/`.pdf` and optional cover (`<= 100 MB`) |
| `POST` | `/api/books` | Persist book metadata row after signed Storage upload completes (`index_status = 'none'`) |
| `GET` | `/api/books/{bookId}` | Fetch single book detail + highlight count |
| `PATCH` | `/api/books/{bookId}` | Update `title`, `author`, `description`, `cover_path`, `status`, `progress_pct`, `last_locator`, `metadata` |
| `DELETE` | `/api/books/{bookId}` | Delete Storage files (`original.*`, `cover.*`) and cascade-delete book row |
| `GET` | `/api/books/{bookId}/download-url` | Issue short-lived (10 min) signed download URL for browser reader |
| `POST` | `/api/books/{bookId}/enrich` | Query Google Books (fallback Open Library) by `title`/`author`/`isbn` and return ranked candidates |
| `POST` | `/api/books/{bookId}/index` | Upsert a batch of `<= 20` client-extracted chunks, embed via Gemini (`768`-dim), update `index_progress` & `index_status` |
| `DELETE` | `/api/books/{bookId}/index` | Delete all `book_chunks` for the book and reset `index_status = 'none'`, `index_progress = 0` |

### 4.3 Discover Hub (Tech/AI News Feed, Bookmarks, Daily Digest, AI Book Picks & Wishlist)
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/discover/feed` | Aggregate enabled built-in + custom RSS/HN sources (`lang=all\|zh\|en`, `sourceId`, `q`, `refresh=1`) with 15-min server cache and merged `bookmarked` state |
| `GET` | `/api/discover/sources` | List built-in presets (merged with user toggles) and user custom RSS feeds |
| `POST` | `/api/discover/sources` | Add a custom RSS/Atom feed (`url`, optional `name`, `language`, `category`); validates via SSRF guard + live XML probe |
| `PATCH` | `/api/discover/sources/{sourceId}` | Toggle `enabled` or update `name`/`language` for a built-in or custom feed source |
| `DELETE` | `/api/discover/sources/{sourceId}` | Delete a user-added custom feed source (built-in presets reject deletion with `400`) |
| `GET` | `/api/discover/bookmarks` | List user's independent news bookmarks (`discover_bookmarks`) |
| `POST` | `/api/discover/bookmarks` | Bookmark a news article by URL (idempotent upsert, separate from `books`) |
| `DELETE` | `/api/discover/bookmarks/{bookmarkId}` | Remove a saved news bookmark |
| `GET` | `/api/discover/digest` | Fetch cached AI Daily Digest for (`date`, `locale`), returning `{ digest: null }` if not yet generated (zero automatic LLM calls) |
| `POST` | `/api/discover/digest` | On-demand generate (or `force: true` regenerate) today's AI Daily Digest in active UI language and cache in `discover_digests` |
| `POST` | `/api/discover/book-picks` | Generate 5–6 AI book recommendations from `topics[]`, optional `prompt`, and optional `includeBookshelf`, enriched concurrently via Google Books / Open Library |
| `GET` | `/api/discover/book-search` | Search Google Books / Open Library (`q`, `isbn`) for manually adding books to the Wishlist |
| `GET` | `/api/wishlist` | List wishlist items filtered by `status` (`all` \| `want` \| `acquired`) |
| `POST` | `/api/wishlist` | Add a book to `wishlist_items` (`title`, `author`, `description`, `coverUrl`, `isbn`, `reason`, `tags`, `source`) |
| `PATCH` | `/api/wishlist/{itemId}` | Update wishlist `status` (`want` \| `acquired`), `reason`, or `tags` |
| `DELETE` | `/api/wishlist/{itemId}` | Delete a wishlist item |

### 4.4 Highlights, Tags & Cross-Book Search
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/highlights` | List highlights filtered by `bookId`, `tagId`, or `color` (includes joined book title & tags) |
| `POST` | `/api/highlights` | Create highlight (`bookId`, `color`, `quoteText`, `noteText`, `chapterTitle`, `locator`, `progressPct`, `tagIds`) and embed asynchronously/inline |
| `PATCH` | `/api/highlights/{highlightId}` | Update `color`, `noteText`, `tagIds` (re-embeds when `noteText` changes) |
| `DELETE` | `/api/highlights/{highlightId}` | Delete highlight and its `highlight_tags` links |
| `GET` | `/api/tags` | List user tags with highlight counts |
| `POST` | `/api/tags` | Create tag (`name`, `color`) |
| `DELETE` | `/api/tags/{tagId}` | Delete tag |
| `GET` | `/api/search` | Cross-book full-text search (`q`, optional `bookId`, `limit`) returning ranked `book_chunks` & `highlights` matches with jump `locator` |

### 4.5 AI Co-Reading Studio (SSE Streaming)
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/ai/chat` | Streaming RAG chat (`scope: 'book' \| 'library'`, optional `bookId`, `conversationId`, `message`, optional `spoilerFree`, `currentProgressPct`) |
| `POST` | `/api/ai/explain` | Streaming spoiler-free explanation or translation of selected passage (`bookId`, `selectedText`, `mode: 'explain' \| 'translate' \| 'context'`, `targetLanguage`, `currentProgressPct`) |
| `POST` | `/api/ai/summarize` | Streaming structured chapter summary (`bookId`, `chapterTitle`, `chapterText`) |
| `POST` | `/api/ai/catch-up` | Streaming spoiler-free "Catch Me Up" recap strictly filtering `progress_pct <= currentProgressPct` (`bookId`, `currentProgressPct`) |
| `GET` | `/api/ai/conversations` | List saved conversations filtered by `scope` and optional `bookId` |
| `GET` | `/api/ai/conversations/{conversationId}` | Get conversation metadata and ordered `ai_messages` with resolved `citations` |
| `DELETE` | `/api/ai/conversations/{conversationId}` | Delete conversation and messages |

### 4.6 Reading Analytics & Settings
| Method | Path | Purpose |
| :--- | :--- | :--- |
| `POST` | `/api/reading-sessions/heartbeat` | Increment daily reading seconds (`bookId`, `sessionDate` `YYYY-MM-DD`, `deltaSeconds` `1..120`) |
| `GET` | `/api/stats` | Return KPI totals (`todaySeconds`, `weekSeconds`, `monthSeconds`, `totalSeconds`, `statusCounts`, `highlightCount`, `activeBooks`) + 365-day `heatmap[]` |
| `GET` | `/api/settings` | Get current `user_settings` + available configured server AI providers |
| `PATCH` | `/api/settings` | Update `locale`, `theme_prefs`, `ai_provider`, `ai_model`, `custom_base_url` |

---

## 5. SSE Streaming Protocol (AI Endpoints)

All four streaming endpoints (`/api/ai/chat`, `/api/ai/explain`, `/api/ai/summarize`, `/api/ai/catch-up`) emit `Content-Type: text/event-stream; charset=utf-8` with structured JSON events:

```text
event: citations
data: {"conversationId":"uuid","citations":[{"id":"chunk-uuid-1","sourceType":"chunk","bookId":"book-uuid","bookTitle":"Deep Work","chapterTitle":"Rule #1","snippet":"...","locator":{"type":"epub","cfi":"epubcfi(/6/8!/4/2)"}}]}

event: delta
data: {"text":"According to the author, deep work requires deliberate rituals [cite:chunk-uuid-1]."}

event: done
data: {"messageId":"msg-uuid","usage":{"promptTokens":820,"completionTokens":194}}
```

On mid-stream error:
```text
event: error
data: {"code":"UPSTREAM_RATE_LIMIT","message":"AI provider rate limit exceeded. Please retry shortly."}
```
