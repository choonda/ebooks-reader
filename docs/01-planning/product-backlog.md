# Product Backlog — ebooks-reader

## Priority Legend

- **P0 (Must Have):** Core V1 MVP launch blocker.
- **P1 (Should Have):** Important V1 value-add included in M1–M4 milestones.
- **P2 (Could Have / V2):** Deferred to `v0.2.0+` after V1 stabilizes.

---

## Epic 1: Foundation, Theme System, i18n & Private Auth (`M0`)

### `US-101` — Whitelisted Personal Login (`P0`, `FR-AUTH-01`, `FR-AUTH-02`)
**As a** personal knowledge base owner, **I want** only my allowlisted email address to sign in while public registration is blocked, **so that** my private library and server-side AI API keys stay protected.
- **Given** a visitor navigates to `/library` without an active session, **When** the Next.js middleware evaluates the request, **Then** they are redirected to `/login`.
- **Given** a user submits an email NOT in `ALLOWED_EMAILS`, **When** `/login` validates the request, **Then** authentication is rejected with `403 FORBIDDEN` and a localized error message.
- **Given** the owner signs in with an allowlisted email, **When** Supabase Auth succeeds, **Then** they are redirected to `/library` and all subsequent queries execute under their authenticated `auth.uid()`.

### `US-102` — Bilingual Interface & Warm Editorial Shell (`P0`, `FR-I18N-01`, `NFR-UX-02`)
**As a** bilingual Chinese/English reader, **I want** the app to default to Simplified Chinese with a live English toggle and warm paper styling, **so that** browsing feels calm and natural in either language.
- **Given** a first-time user opens the app, **When** the page loads, **Then** the interface renders in Simplified Chinese (`zh`) with Warm Editorial Light Paper tokens.
- **Given** the user toggles the language switch to English (`en`), **When** the preference updates, **Then** all navigation, labels, and empty states update immediately and persist in `user_settings.locale`.

---

## Epic 2: Book Ingestion, Bookshelf & Discover Hub (`M1`, `M6`)

### `US-201` — Drag-and-Drop EPUB & PDF Upload (`P0`, `FR-ING-01`, `NFR-COST-01`)
**As a** reader, **I want** to upload local `.epub` and `.pdf` files and start reading immediately, **so that** my personal ebook collection is accessible from any device.
- **Given** the user drops a valid 15 MB `.epub` or `.pdf` onto `/library`, **When** upload completes via Supabase signed URL, **Then** the browser extracts embedded title/author/cover, creates a `books` row with `index_status = 'none'`, and displays the book card immediately without triggering AI indexing.
- **Given** the user uploads an unsupported file type (e.g., `.exe`) or a file `> 100 MB`, **When** validation runs, **Then** the upload is rejected with a clear localized error before touching Storage.

### `US-203` — Metadata & Cover Enrichment (`P1`, `FR-ING-04`)
**As a** reader, **I want** to auto-fill missing covers, authors, and descriptions using Google Books or Open Library, **so that** my bookshelf looks tidy even when uploaded files have messy metadata.
- **Given** the user opens "Edit Metadata" on a book card and clicks "Auto-Enrich", **When** `/api/books/{bookId}/enrich` queries Google Books and falls back to Open Library, **Then** selectable candidate matches appear and applying one updates `books` cleanly.

### `US-204` — Bilingual Tech & AI News Feed, Custom RSS & Bookmarks (`P0`, `FR-DISC-01`, `FR-DISC-02`, `FR-DISC-03`, `NFR-SEC-02`)
**As a** tech-curious reader, **I want** a bilingual Chinese/English tech & AI news feed with custom RSS subscription management and independent bookmarks that open original articles in a new tab, **so that** I can stay current without cluttering my ebook bookshelf.
- **Given** the user opens `/discover` (Tech News tab), **When** `GET /api/discover/feed` aggregates enabled built-in sources (Hacker News, The Verge, Ars Technica, OpenAI Blog, 少数派, 阮一峰周刊, 36氪) and user custom RSS feeds with 15-minute server caching, **Then** cards render with language/source filters and clicking any headline opens the original article in a new tab.
- **Given** the user adds a custom RSS URL in the Source Manager modal, **When** `POST /api/discover/sources` validates it through the SSRF guard and XML parser, **Then** public valid feeds are persisted in `discover_feed_sources` while private/loopback URLs (e.g. `http://127.0.0.1:8080/feed`) are rejected with `400 SSRF_BLOCKED`.
- **Given** the user clicks the Bookmark icon on a news card, **When** `POST /api/discover/bookmarks` succeeds, **Then** the item is saved in `discover_bookmarks` (never in `books`) and appears under the "Bookmarked" filter in `/discover`.

### `US-205` — On-Demand AI Daily Digest (`P1`, `FR-DISC-04`)
**As a** busy reader, **I want** an on-demand button that summarizes today's bilingual tech headlines into concise takeaways in my active UI language, **so that** I can scan key news in 30 seconds without automatic token burn.
- **Given** the user opens `/discover`, **When** no digest exists for today, **Then** zero LLM calls are triggered automatically and a "Generate Daily Digest" button is shown.
- **Given** the user clicks "Generate Daily Digest", **When** `POST /api/discover/digest` runs the configured AI model, **Then** 5–8 structured takeaways with clickable source links are rendered and cached in `discover_digests` for the rest of the day (with a manual "Regenerate" option).

### `US-206` — AI Book Picks & Independent Wishlist (`P0`, `FR-DISC-05`)
**As a** reader looking for interesting next reads, **I want** AI-curated book recommendations verified with real covers/descriptions and an independent Wishlist (supporting both AI picks and manual search), **so that** I can track books I want to acquire later without mixing unowned books into my Bookshelf.
- **Given** the user selects preset topic tags or enters a prompt (optionally checking "Use my bookshelf tastes") on the **AI Book Picks & Wishlist** tab, **When** `POST /api/discover/book-picks` runs, **Then** 5–6 curated book recommendations appear with AI pitch reasons and real Google Books / Open Library metadata (cover, description, ISBN).
- **Given** the user clicks "Add to Wishlist" on an AI pick or searches manually via `GET /api/discover/book-search`, **When** `POST /api/wishlist` succeeds, **Then** the book is persisted in `wishlist_items` with status `want`, and can later be marked `acquired` or deleted.

---

## Epic 3: Unified Reader, PDF Tinting & Highlights (`M2`)

### `US-301` — Unified EPUB (`foliate-js`) & PDF (`PDF.js`) Reading with Sync (`P0`, `FR-RDR-01`, `FR-RDR-02`, `FR-RDR-04`)
**As a** multi-device reader, **I want** smooth reading for both EPUB and PDF with synced position and typography settings, **so that** I can switch between laptop and phone seamlessly.
- **Given** the user opens an EPUB at `/read/{bookId}`, **When** they turn pages and adjust font size/line height/theme, **Then** `foliate-js` updates layout immediately, `user_settings.theme_prefs` saves, and `books.last_locator` + `progress_pct` sync after a 2-second debounce.
- **Given** the user opens the same book on another device, **When** the reader mounts, **Then** it automatically restores the exact `last_locator` CFI or PDF page.

### `US-302` — PDF Paper/Sepia/Dark Tinting (`P0`, `FR-RDR-03`)
**As a** PDF reader, **I want** bright white PDF pages to adopt warm sepia paper or dark mode colors, **so that** reading PDFs feels as gentle on my eyes as reading EPUBs.
- **Given** the user opens a PDF and selects the `Sepia` theme, **When** the canvas renders, **Then** a warm paper background (`#F3EAD8`) with `mix-blend-mode: multiply` tinting is applied.
- **Given** the user selects `Dark` mode on a PDF, **When** the canvas renders, **Then** smart color inversion (`invert(0.88) hue-rotate(180deg)`) activates, with a quick toggle to restore original colors for photo-heavy pages.

### `US-303` — Zero-Chrome ↔ 3-Panel Studio & Mobile Bottom Sheet (`P0`, `FR-RDR-05`, `FR-RDR-06`)
**As a** reader, **I want** to hide all chrome for immersive reading or expand a 3-panel workspace for deep study—and enjoy touch-friendly controls on mobile, **so that** the UI adapts to my reading mode.
- **Given** a desktop user presses `F` or taps the center reading area, **When** Zero-Chrome toggles on, **Then** topbar and left/right panels animate away cleanly.
- **Given** a mobile user (`< 1024px`) taps the right 25% of the screen, **When** reading an EPUB or PDF, **Then** the reader advances one page; tapping the AI/Notes icon opens a swipeable Bottom Sheet.

### `US-304` — 4-Color Highlights, Notes, Tags & Jump-Back Flash (`P0`, `FR-NOTE-01`, `FR-NOTE-02`, `FR-NOTE-03`, `FR-NOTE-04`)
**As a** knowledge collector, **I want** to highlight passages in 4 colors, attach notes and tags, search across all books, and click any note to jump straight back to the passage, **so that** my annotations stay connected to their source context.
- **Given** the user selects text in an EPUB or text-layer PDF and clicks the `amber` swatch, **When** `POST /api/highlights` succeeds, **Then** the passage renders highlighted in-place and appears in the book sidebar and `/notes`.
- **Given** the user clicks a highlight on `/notes` or in `/api/search` results, **When** `/read/{bookId}?jump=<locator>` opens, **Then** the reader scrolls/turns to that exact passage and plays a 2.5-second warm amber pulse animation.

---

## Epic 4: On-Demand RAG & Spoiler-Free AI Studio (`M3`)

### `US-401` — Manual On-Demand Client-Side Indexing (`P0`, `FR-AI-01`, `NFR-REL-01`)
**As a** cost-conscious reader, **I want** to manually trigger AI indexing only on books I care about, with live progress and retry safety, **so that** stockpiling unread books never wastes API quota.
- **Given** a newly uploaded book has `index_status = 'none'`, **When** the user clicks "Build AI Index", **Then** the browser extracts chunks (`progress_pct`, `locator`, `chapter_title`, `content`), sends batches of 20 chunks to `POST /api/books/{bookId}/index`, and updates the live progress badge until `index_status = 'ready'`.
- **Given** a scanned image PDF yields `0` extractable text characters, **When** indexing is triggered, **Then** the UI aborts cleanly with a clear localized message explaining that scanned PDF OCR is not enabled in V1.

### `US-402` — Clickable Inline Citations in Single-Book & Cross-Library RAG (`P0`, `FR-AI-02`, `FR-AI-05`)
**As a** researcher, **I want** every AI answer to include clickable citation chips pointing to exact chapters/pages across my books and highlights, **so that** I can verify claims instantly.
- **Given** the user asks a question in the reader AI drawer or `/chat`, **When** `/api/ai/chat` streams tokens with `[cite:<id>]` markers, **Then** the UI renders clickable chips `[Book Title · Chapter/Page]`.
- **Given** the user clicks a citation chip, **When** clicked in single-book mode (or cross-book `/chat`), **Then** the reader jumps directly to the cited `locator` and triggers the pulse highlight animation.

### `US-403` — Spoiler-Free "Catch Me Up" & Contextual Explain (`P0`, `FR-AI-03`)
**As a** reader returning to a book after several days, **I want** an AI recap and concept/character explanation strictly limited to what I have already read, **so that** I never get spoiled.
- **Given** a user is at `progress_pct = 0.35` in an indexed book, **When** they click "Catch Me Up" (`POST /api/ai/catch-up`) or "Explain in Context" (`POST /api/ai/explain`), **Then** `match_book_chunks` filters `progress_pct <= 0.35`, and zero chunks with `progress_pct > 0.35` are passed to the LLM prompt.

### `US-404` — Chapter Summary & Multi-Provider Settings (`P1/P0`, `FR-AI-04`, `FR-AI-06`)
**As a** power user, **I want** one-click chapter summaries and the ability to switch chat models (Gemini, OpenAI, DeepSeek, OpenRouter) in Settings, **so that** I am never locked into one LLM vendor.
- **Given** the user selects `DeepSeek` in `/settings` (with `DEEPSEEK_API_KEY` configured), **When** they run `/api/ai/summarize` or `/api/ai/chat`, **Then** Vercel AI SDK routes chat generation to DeepSeek while continuing to use consistent 768-dim Gemini embeddings for retrieval.

---

## Epic 5: Reading Analytics & Polish (`M4`–`M5`)

### `US-501` — Active Reading Duration & Yearly Heatmap (`P1`, `FR-STAT-01`, `FR-STAT-02`, `FR-STAT-03`)
**As a** reader, **I want** my reading time tracked automatically while reading and visualized on a 365-day heatmap, **so that** I can build a consistent reading habit.
- **Given** the reader tab is visible and the user interacted within the last 60 seconds, **When** 30 seconds elapse, **Then** the client posts a heartbeat to `POST /api/reading-sessions/heartbeat` incrementing today's `duration_seconds`.
- **Given** the user visits `/stats`, **When** `GET /api/stats` returns, **Then** summary cards (`want`/`reading`/`finished` counts, total hours, highlights) and a 365-day interactive heatmap render accurately.

---

## Deferred Backlog (`V2 / P2`)

- **`US-901` (`P2`):** Export book highlights, notes, and AI summaries to standard Markdown / Obsidian format.
- **`US-902` (`P2`):** Small-circle invite code generation, per-user usage quotas, and encrypted per-user BYOK API keys.
- **`US-903` (`P2`):** On-demand single-page Vision OCR for scanned PDFs.
- **`US-904` (`P2`):** Storage adapter switch to Cloudflare R2 (10 GB free) when library outgrows Supabase Storage 1 GB.
- **`US-905` (`P2`):** Spaced-repetition flashcards and MOBI/AZW3 format expansion.
