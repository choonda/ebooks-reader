# Software Requirements Specification (SRS) — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-01-SRS` |
| **Version** | `1.1.0` |
| **Status** | Approved |
| **Date** | `2027-01-01` |

---

## 1. Definitions & Acronyms

| Term / Acronym | Definition |
| :--- | :--- |
| **CFI** | EPUB Canonical Fragment Identifier — a standardized string identifying an exact range/position inside an EPUB document. |
| **FTS** | Full-Text Search — lexical keyword search powered by PostgreSQL `tsvector` and GIN indexes. |
| **Locator** | Unified JSON coordinate object (`{ type, cfi?, page?, chapterTitle?, quote? }`) representing a jumpable location in an EPUB or PDF. |
| **RSS / Atom** | Standard XML syndication formats used by tech publications and engineering blogs for live news feeds. |
| **Wishlist** | User's personal "want-to-read" book tracker stored separately from owned EPUB/PDF files on the Bookshelf. |
| **RAG** | Retrieval-Augmented Generation — retrieving semantically relevant passages from `pgvector` to ground LLM responses. |
| **RLS** | Row-Level Security — PostgreSQL policy enforcement restricting rows to `auth.uid() = user_id`. |
| **SSE** | Server-Sent Events — unidirectional HTTP streaming protocol used for token-by-token AI responses. |
| **Zero-Chrome** | Distraction-free reading mode where navigation bars and side panels are hidden to show pure page content. |

---

## 2. System Context & User Personas

- **Primary Persona — Personal Knowledge Builder (V1):** Reads Chinese and English technical, business, and literature books across laptop, tablet, and phone browsers. Wants Apple Books-level typography, effortless highlighting, fast cross-book recall, and trustworthy AI assistance without paying high SaaS fees or leaking spoilers.
- **Secondary Persona — Invited Circle Member (Phase 2 / V2):** A trusted friend or colleague granted invite-only access whose library, highlights, AI conversations, and reading stats are completely isolated via Supabase RLS.

---

## 3. Functional Requirements

### 3.1 Authentication & Access Control (`FR-AUTH`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-AUTH-01** | The system SHALL authenticate users via Supabase Auth (email/password or magic link) and protect all dashboard, reader, and `/api/*` routes (except `/api/health` and `/login`). | P0 |
| **FR-AUTH-02** | In V1 private mode, the system SHALL reject logins or signups from any email not listed in the server-side `ALLOWED_EMAILS` environment variable. | P0 |
| **FR-AUTH-03** | Every database table and Supabase Storage object path (`{user_id}/{book_id}/...`) SHALL bind to `user_id` and enforce PostgreSQL RLS so users can only access their own records. | P0 |

### 3.2 Book Ingestion, Bookshelf & Discover Hub (`FR-ING`, `FR-DISC`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-ING-01** | Users SHALL be able to upload local `.epub` and `.pdf` files via drag-and-drop, file picker, or **Google Drive Picker** (minimal `drive.file` OAuth scope, browser-side fetch + signed Supabase Storage upload), extracting embedded title, author, and cover image client-side when present. | P0 |
| **FR-ING-04** | Users SHALL be able to edit book metadata (title, author, description, reading status, cover) and trigger one-click metadata lookup/enrichment via **Google Books API** and **Open Library API**. | P1 |
| **FR-ING-05** | The Bookshelf (`/library`) SHALL display books with cover art, author, format badge, reading progress bar, status (`want` / `reading` / `finished`), and AI index badge (`none` / `indexing` / `ready` / `failed`), with filtering and sorting. | P0 |
| **FR-DISC-01** | The Discover page (`/discover`) SHALL present a **Tech & AI News Feed** tab aggregating bilingual English/Chinese built-in sources (Hacker News, The Verge, Ars Technica, OpenAI Blog, 少数派, 阮一峰科技爱好者周刊, 36氪) with live server-side fetching (15-minute per-source cache), language/source/keyword filtering, and direct external-link reading (news SHALL NOT be inserted into `books` or the Bookshelf). | P0 |
| **FR-DISC-02** | Users SHALL be able to manage feed subscriptions in `/discover`: toggle built-in or custom feeds on/off, add custom RSS/Atom feed URLs (SSRF-guarded and XML-validated server-side), and delete custom feeds, persisted in `discover_feed_sources` with RLS. | P0 |
| **FR-DISC-03** | Users SHALL be able to bookmark news items into an independent **News Bookmarks** view inside `/discover` (`discover_bookmarks` table, strictly separate from the Bookshelf) and filter between All News and Bookmarked News. | P1 |
| **FR-DISC-04** | Users SHALL be able to trigger an **on-demand AI Daily Digest** ("生成今日速览", zero automatic API calls) that synthesizes current bilingual headlines in the active UI language (`zh`/`en`) into 5–8 clickable takeaways with source links, cached per `(user_id, digest_date, locale)` in `discover_digests` with a manual regenerate option. | P1 |
| **FR-DISC-05** | The Discover page (`/discover`) SHALL present a second **AI Book Picks & Wishlist** tab (top: AI recommendation studio with preset topic tags, free-text prompt, and optional "use my bookshelf tastes" toggle; recommendations enriched concurrently via Google Books / Open Library for verified covers, descriptions, and ISBNs; bottom: persistent `wishlist_items` list supporting one-click save from AI picks, manual Google Books / Open Library search-and-add, status toggling between `want` and `acquired`, and deletion). | P0 |

### 3.3 Unified Dual-Engine Reader (`FR-RDR`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-RDR-01** | The reader SHALL render `.epub` files using **`foliate-js`** wrapped behind a unified `ReaderAdapter`, supporting table of contents navigation, paginated and scrolled reading modes, and exact CFI tracking. | P0 |
| **FR-RDR-02** | The reader SHALL render text-layer `.pdf` files using **`PDF.js`** (`pdfjs-dist`) with selectable text layers and page navigation; scanned image PDFs SHALL still render cleanly page-by-page without automatic OCR. | P0 |
| **FR-RDR-03** | The reader SHALL provide **PDF paper-tinting modes** matching the active reading theme: Warm Paper (`Light Paper`), `Sepia` (`mix-blend-mode: multiply` over warm paper canvas), and `Dark` (`invert(0.88) hue-rotate(180deg)`), plus a per-book toggle to view original PDF colors. | P0 |
| **FR-RDR-04** | The reader SHALL allow customization of theme (Light Paper / Sepia / Dark), CJK/Latin font family (Serif / Sans), font size, and line height, persisting preferences to `user_settings` and syncing `last_locator` + `progress_pct` across devices. | P0 |
| **FR-RDR-05** | On desktop viewports (`>= 1024px`), the reader SHALL support one-click and keyboard (`F`) toggling between **Zero-Chrome Pure Paper**, **2-Panel Companion**, and **3-Panel Research Studio** (Left: TOC/Highlights/Tags, Center: Text, Right: AI Studio). | P0 |
| **FR-RDR-06** | On mobile and tablet viewports (`< 1024px`), the reader SHALL support left/right tap-zone pagination, a compact floating selection toolbar, and a swipeable **Bottom Sheet** for notes and AI chat. | P0 |

### 3.4 Highlights, Notes, Tags & Search (`FR-NOTE`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-NOTE-01** | Selecting text inside an EPUB or text-layer PDF SHALL open a floating toolbar offering 4 highlight colors (`amber`, `sage`, `sky`, `rose`), note editing, tag assignment, and quick AI actions (Explain / Translate). | P0 |
| **FR-NOTE-02** | Users SHALL be able to create, edit, and delete tags, attach multiple tags to any highlight, and view all highlights aggregated across books by tag on `/notes`. | P0 |
| **FR-NOTE-03** | Clicking any highlight card (in the reader sidebar, `/notes` page, or search results) SHALL open the corresponding book, navigate to its exact `locator`, and play a 2.5-second warm amber pulse animation. | P0 |
| **FR-NOTE-04** | Users SHALL be able to run cross-book full-text keyword search (`/api/search`) across indexed `book_chunks` and all `highlights` (`quote_text` and `note_text`), with snippet previews and jump-back links. | P0 |
| **FR-NOTE-05** | Creating or updating a highlight SHALL generate a 768-dim embedding stored on `highlights.embedding` so user annotations automatically participate in cross-library RAG queries. | P1 |

### 3.5 On-Demand RAG Indexing & AI Co-Reading (`FR-AI`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-AI-01** | Book uploads SHALL NOT trigger automatic embedding. Users SHALL explicitly click **"Build AI Index" ("建立 AI 索引")** on a book card or inside the reader; the browser SHALL extract text chunks (500–800 chars with `progress_pct` and `locator`) and upload them in rate-limited batches (20 chunks/request) with live progress percentage and retry support. | P0 |
| **FR-AI-02** | Every RAG response (single-book or cross-library) SHALL ground claims in retrieved chunks/highlights using `[cite:<id>]` tokens rendered as clickable inline citation chips (`[Book · Chapter/Page]`) that jump directly to the passage and flash-highlight it. | P0 |
| **FR-AI-03** | **Spoiler-Free Mode:** Both **"Catch Me Up" ("前情回顾")** and **"Explain in Book Context" ("结合上下文解释")** SHALL enforce `progress_pct <= current_progress_pct` inside the PostgreSQL `match_book_chunks` RPC so unread content is strictly excluded from retrieval. | P0 |
| **FR-AI-04** | Users SHALL be able to request a structured **Chapter Summary** for the currently viewed chapter or page range, optionally saving the summary as a book note. | P1 |
| **FR-AI-05** | Users SHALL be able to hold persistent streaming AI conversations scoped either to the **current book** (inside the reader panel) or the **entire indexed library + all highlights** (on `/chat`). | P0 |
| **FR-AI-06** | The AI orchestration layer SHALL use **Vercel AI SDK** defaulting to **Gemini** (chat + 768-dim embeddings) while allowing users to switch the chat/summary provider and model in `/settings` (Gemini, OpenAI, DeepSeek, OpenRouter). | P0 |

### 3.6 Reading Analytics (`FR-STAT`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-STAT-01** | While the reader tab is visible and active (idle timeout 60s), the client SHALL send periodic reading heartbeats (every 30s) to increment daily `reading_sessions.duration_seconds`. | P1 |
| **FR-STAT-02** | The `/stats` dashboard SHALL display total reading time (today / week / month / all-time), counts of `want` / `reading` / `finished` books, total highlights, and currently-reading progress cards. | P1 |
| **FR-STAT-03** | The `/stats` dashboard SHALL render a 365-day **Reading Heatmap** colored by daily reading minutes with hover/tap tooltips. | P1 |

### 3.7 Internationalization (`FR-I18N`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| **FR-I18N-01** | All UI labels, navigation, empty states, notifications, and AI quick-action labels SHALL support **Simplified Chinese (`zh`, default)** and **English (`en`)**, switchable live without losing reading position. | P0 |

---

## 4. Non-Functional Requirements

| ID | Category | Requirement | Target Metric |
| :--- | :--- | :--- | :--- |
| **NFR-PERF-01** | Performance | Bookshelf initial load (up to 200 books) | `< 1.0s` LCP on broadband |
| **NFR-PERF-02** | Performance | Reader page turn / CFI jump latency (cached file) | `< 150ms` p95 |
| **NFR-PERF-03** | Performance | AI streaming first token latency (TTFT) | `< 2.5s` p95 (excluding upstream LLM outage) |
| **NFR-SEC-01** | Security | Tenant isolation | 100% of tables & storage objects enforce Supabase RLS (`auth.uid() = user_id`) |
| **NFR-SEC-02** | Security | SSRF protection on custom RSS feeds | Reject private/loopback/link-local IPs (`127.0.0.0/8`, `10.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::1`), allow `http`/`https` only, enforce safe fetch timeout & payload size cap |
| **NFR-SEC-03** | Security | Secret hygiene | API keys and `SUPABASE_SERVICE_ROLE_KEY` NEVER exposed to client bundle (`NEXT_PUBLIC_*` restricted to Supabase URL & anon key only) |
| **NFR-SEC-04** | Security | Input validation | All API route payloads validated with `zod` schemas |
| **NFR-REL-01** | Reliability | Resumable AI indexing | Partial indexing failures persist `index_progress` and allow resuming or clean reset without orphan duplicate chunks |
| **NFR-REL-02** | Reliability | Progress sync durability | Reading position debounced (`2s`) and flushed on `visibilitychange` / `pagehide` |
| **NFR-UX-01** | Usability | Responsive support | Full usability across Desktop (`>=1024px`), Tablet (`768–1023px`), and Mobile (`375–767px`) |
| **NFR-UX-02** | Usability | Contrast & typography | WCAG AA contrast (`>= 4.5:1`) for body text across Light Paper, Sepia, and Dark themes |
| **NFR-UX-03** | Usability | Graceful unconfigured state | If Supabase or AI keys are missing locally, show a clear setup checklist instead of crashing |
| **NFR-COST-01** | Cost | Serverless timeout safety | No single API request exceeds 8 seconds on Vercel Hobby; heavy parsing runs client-side |
| **NFR-COST-02** | Cost | Zero-waste embeddings | Zero embedding API calls on book upload; indexing strictly opt-in per book |

---

## 5. System Constraints & Assumptions

1. **Client Browser Capabilities:** Requires a modern evergreen browser (Chrome, Edge, Safari, Firefox) supporting ES modules, Canvas, `IntersectionObserver`, and Web Streams.
2. **DRM-Free Files Only:** Local uploads must be DRM-free `.epub` or `.pdf` files; encrypted DRM formats (`.acsm`, Kindle KFX DRM) are not supported.
3. **Scanned PDFs:** Scanned PDFs without an embedded text layer cannot be highlighted by text selection or indexed for RAG in V1; the UI must detect zero extracted text during indexing and inform the user clearly.
4. **Vector Dimension Consistency:** `pgvector` columns are fixed at `vector(768)` (matching Gemini `text-embedding-004` / `gemini-embedding-001` with `outputDimensionality: 768`) across V1.
