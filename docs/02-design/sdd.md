# Software Design Document (SDD) — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-02-SDD` |
| **Version** | `1.1.0` |
| **Status** | Approved |
| **Date** | `2027-01-01` |

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    Browser["Client Browser (Desktop / Tablet / Mobile)"]

    subgraph Frontend["Next.js 15 App Router UI (Vercel)"]
        Pages["Dashboard, Discover, Notes, Global Chat, Stats, Settings"]
        ReaderShell["ReaderShell (Zero-Chrome / 2-Panel / 3-Panel / Bottom Sheet)"]
        Adapter["ReaderAdapter (foliate-js EPUB + PDF.js PDF)"]
        ClientChunker["Client-Side Text Extractor & Semantic Chunker"]
        Pages --> ReaderShell
        ReaderShell --> Adapter
        Adapter --> ClientChunker
    end

    subgraph Backend["Next.js Route Handlers (Serverless API)"]
        BooksAPI["Books & Signed Storage URL API"]
        DiscoverAPI["Discover Feed, Custom RSS, Digest, Book Picks & Wishlist API"]
        NotesAPI["Highlights, Tags & FTS Search API"]
        AIAPI["AI Studio Streaming API (Vercel AI SDK)"]
        StatsAPI["Reading Heartbeat & Analytics API"]
    end

    subgraph Supabase["Supabase Platform (RLS Enabled)"]
        SupaAuth["Supabase Auth (Email Allowlist)"]
        SupaStorage["Supabase Storage (Private books Bucket)"]
        SupaPG["PostgreSQL (Business Tables + FTS GIN)"]
        SupaVec["pgvector (768-dim HNSW + Spoiler-Free RPC)"]
    end

    subgraph External["External APIs"]
        Gemini["Google Gemini (Default Chat + 768-dim Embeddings)"]
        AltLLMs["OpenAI / DeepSeek / OpenRouter (Switchable Chat)"]
        ExternalFeeds["Hacker News / Curated & Custom RSS Feeds / Google Books / Open Library"]
    end

    Browser --> Frontend
    Frontend --> Backend
    Frontend --> SupaStorage
    Backend --> Supabase
    DiscoverAPI --> ExternalFeeds
    DiscoverAPI --> Gemini
    DiscoverAPI --> AltLLMs
    BooksAPI --> ExternalFeeds
    AIAPI --> Gemini
    AIAPI --> AltLLMs
```

---

## 2. Tech Stack & Component Responsibilities

| Component | Technology | Responsibility |
| :--- | :--- | :--- |
| **App Shell & Routing** | Next.js 15 (App Router), React 19, TypeScript | SSR/CSR hybrid pages, auth middleware, route handlers |
| **UI & Theming** | Tailwind CSS v4, shadcn/ui, CSS Variables | Warm Editorial tokens (Light Paper / Sepia / Dark), responsive panels & Bottom Sheet |
| **Localization** | `next-intl` | Simplified Chinese (`zh`, default) and English (`en`) runtime switching |
| **EPUB Renderer** | `foliate-js` (client-only dynamic import) | Paginated/scrolled EPUB rendering, TOC extraction, CFI range tracking & highlight overlays |
| **PDF Renderer** | `pdfjs-dist` (`PDF.js`) | Canvas + text-layer rendering, page navigation, selection geometry, CSS paper/sepia/dark tinting |
| **Reader Abstraction** | `ReaderAdapter` (`src/lib/reader/adapter.ts`) | Format-agnostic API (`goTo`, `flashHighlight`, `renderHighlights`, `applyTheme`, `extractChunks`) |
| **Persistence & Auth** | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | Cookie-based auth session, RLS-protected PostgreSQL, `pgvector`, signed Storage URLs |
| **AI Orchestration** | Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`) | Streaming SSE chat/explain/summarize/catch-up, provider factory, 768-dim Gemini embeddings |
| **Validation & Parsing** | `zod`, `fast-xml-parser` | Strict API input validation, RSS 2.0 / Atom XML feed parsing |

---

## 3. Core Pipelines & Interaction Sequences

### 3.1 On-Demand Client-Side RAG Indexing Pipeline

```mermaid
sequenceDiagram
    participant U as User
    participant B as Browser (ReaderAdapter + Chunker)
    participant API as Next.js (/api/books/:id/index)
    participant Emb as Gemini Embedding API
    participant DB as Supabase (pgvector)

    U->>B: Click "Build AI Index"
    B->>API: GET /api/books/:id/download-url
    API-->>B: Signed Supabase Storage URL (10 min TTL)
    B->>B: Extract chapters/pages & split into 500-800 char chunks
    Note over B: Each chunk gets chunk_index, progress_pct (0..1), locator JSON
    loop Batches of 20 chunks (with backoff on 429)
        B->>API: POST /api/books/:id/index (batch chunks, batchIndex, totalChunks)
        API->>Emb: Embed batch texts (768 dimensions)
        Emb-->>API: float32[768] vectors
        API->>DB: Upsert book_chunks + update books.index_progress
        API-->>B: Progress ACK (indexedCount, status)
        B-->>U: Update live progress badge (e.g. 60%)
    end
    API->>DB: Set books.index_status = 'ready'
    B-->>U: Show "AI Ready" badge
```

### 3.2 Spoiler-Free AI Co-Reading & Clickable Citation Flow

```mermaid
sequenceDiagram
    participant U as User (at progress_pct = 0.35)
    participant UI as Reader AI Studio
    participant API as Next.js (/api/ai/catch-up or /api/ai/chat)
    participant DB as Supabase (pgvector RPC)
    participant LLM as Active Chat LLM (Vercel AI SDK)

    U->>UI: Ask question or click "Catch Me Up"
    UI->>API: POST with bookId, prompt, currentProgressPct (0.35), spoilerFree (true)
    API->>DB: RPC match_book_chunks(embedding, k=8, bookId, maxProgress=0.35)
    Note over DB: SQL enforces WHERE progress_pct <= 0.35
    DB-->>API: Top-K grounded chunks + locators
    API->>LLM: Stream prompt with numbered sources [cite:chunk_id]
    API-->>UI: SSE stream (citation manifest + text deltas)
    UI-->>U: Render streaming text with clickable [Book · Ch.4] chips
    U->>UI: Click citation chip [Book · Ch.4]
    UI->>UI: ReaderAdapter.goTo(locator) + flashHighlight(locator, 2500ms)
```

---

## 4. Security, Cost & Reliability Guardrails

1. **RLS-First Multi-Tenant Isolation:** All database queries from Next.js Route Handlers execute using the user's authenticated Supabase cookie session (`createServerClient` with anon key) so PostgreSQL RLS (`auth.uid() = user_id`) is always enforced—never bypassing RLS with `SUPABASE_SERVICE_ROLE_KEY` in normal request handlers.
2. **Allowlist Gate:** Middleware + Auth callback verify `user.email` against `ALLOWED_EMAILS` (case-insensitive trimmed list) during V1 private mode.
3. **SSRF Protection (`src/lib/security/ssrf.ts`):** Any user-provided custom RSS/Atom feed URL must:
   - Use `http:` or `https:` protocol only.
   - Resolve DNS and reject loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10/8`, `172.16/12`, `192.168/16`), link-local/cloud metadata (`169.254.0.0/16`, `fe80::/10`), and carrier-grade NAT (`100.64/10`).
   - Enforce response payload cap and per-source fetch timeout (`10s–15s`).
4. **Serverless Timeout Safety:** Raw files upload directly from browser to Supabase Storage via signed URLs; EPUB/PDF parsing runs client-side; indexing sends `<= 20` chunks per request (`< 4s` per invocation).
5. **Graceful Unconfigured Mode:** A shared config inspector (`src/lib/env.ts`) detects missing Supabase or AI keys and renders a friendly setup checklist banner rather than throwing unhandled 500 errors.

---

## 5. Deployment Topology

```text
[ Browser (PC / iPad / Phone) ]
       │
       ├── HTTPS (UI + /api/* SSR/SSE) ──▶ [ Vercel (Next.js 15 App Router) ]
       │                                           │
       │                                           ├── Authenticated RLS SQL / RPC ──▶ [ Supabase PostgreSQL + pgvector ]
       │                                           ├── Auth Session Validation     ──▶ [ Supabase Auth ]
       │                                           ├── AI Streaming & Embeddings   ──▶ [ Gemini / OpenAI / DeepSeek / OpenRouter ]
       │                                           └── SSRF-Guarded Proxy          ──▶ [ Hacker News / RSS Feeds / Google Books / Open Library ]
       │
       └── Direct Signed URL Upload/Download ───────────────────────────────────────▶ [ Supabase Storage (books bucket) ]
```

---

## 6. Complete File-Level Directory Blueprint

Every planned file and its exact path so AI coding sessions place modules consistently:

```text
ebooks-reader/
├── .env.example
├── .gitignore
├── CHANGELOG.md
├── README.md
├── next.config.ts
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── docs/                                        # Complete SDLC documentation suite
├── messages/
│   ├── zh.json                                  # Default Simplified Chinese UI strings
│   └── en.json                                  # English UI strings
├── supabase/
│   └── migrations/
│       ├── 0001_initial_schema.sql              # Core 9 tables, RLS, Storage bucket policies, pgvector HNSW, FTS & RPCs
│       ├── 0002_reading_session_heartbeat_rpc.sql # Atomic daily reading duration upsert RPC
│       └── 0003_discover_feed_and_wishlist.sql  # discover_feed_sources, discover_bookmarks, discover_digests, wishlist_items + RLS
└── src/
    ├── middleware.ts                            # Auth session refresh + allowlist protection + locale cookie
    ├── app/
    │   ├── layout.tsx                           # Root layout, fonts (Inter/Newsreader/Noto), Theme & Intl providers
    │   ├── globals.css                          # Warm Editorial CSS tokens, PDF tinting classes, highlight pulse keyframes
    │   ├── (auth)/
    │   │   ├── login/page.tsx                   # Whitelisted email login page
    │   │   └── auth/callback/route.ts           # Supabase Auth callback + ALLOWED_EMAILS enforcement
    │   ├── (dashboard)/
    │   │   ├── layout.tsx                       # Responsive shell (desktop sidebar + mobile bottom nav)
    │   │   ├── page.tsx                         # Redirects to /library
    │   │   ├── library/page.tsx                 # Bookshelf grid, status/format/index filters, drag-drop upload
    │   │   ├── discover/page.tsx                # Discover Hub: Tech/AI News Feed + AI Book Picks & Wishlist (2 Tabs)
    │   │   ├── notes/page.tsx                   # Cross-book highlights, tag filter & cross-book FTS search
    │   │   ├── chat/page.tsx                    # Cross-library global RAG chat studio
    │   │   ├── stats/page.tsx                   # Reading metrics cards & 365-day heatmap
    │   │   └── settings/page.tsx                # Language, default typography, AI provider/model config
    │   ├── read/
    │   │   └── [bookId]/page.tsx                # Full-screen immersive reader (Zero-Chrome ↔ 3-Panel + Bottom Sheet)
    │   └── api/
    │       ├── health/route.ts                  # Health & config readiness endpoint
    │       ├── books/
    │       │   ├── route.ts                     # GET list, POST create book record
    │       │   ├── upload-url/route.ts          # POST signed upload URL for EPUB/PDF/cover
    │       │   └── [bookId]/
    │       │       ├── route.ts                 # GET detail, PATCH metadata/progress/status, DELETE book
    │       │       ├── download-url/route.ts    # GET signed download URL
    │       │       ├── enrich/route.ts          # POST Google Books / Open Library metadata lookup
    │       │       └── index/route.ts           # POST batch chunk embedding upsert, DELETE reset index
    │       ├── discover/
    │       │   ├── feed/route.ts                # GET aggregated bilingual HN + RSS feed (15m cache)
    │       │   ├── sources/
    │       │   │   ├── route.ts                 # GET list sources, POST add SSRF-checked custom RSS
    │       │   │   └── [sourceId]/route.ts      # PATCH toggle/rename source, DELETE custom source
    │       │   ├── bookmarks/
    │       │   │   ├── route.ts                 # GET news bookmarks, POST bookmark article
    │       │   │   └── [bookmarkId]/route.ts    # DELETE news bookmark
    │       │   ├── digest/route.ts              # GET cached daily digest, POST on-demand AI digest
    │       │   ├── book-picks/route.ts          # POST AI book recommendations + metadata enrichment
    │       │   └── book-search/route.ts         # GET Google Books / Open Library search for wishlist
    │       ├── wishlist/
    │       │   ├── route.ts                     # GET list wishlist, POST create wishlist item
    │       │   └── [itemId]/route.ts            # PATCH status/reason/tags, DELETE wishlist item
    │       ├── highlights/
    │       │   ├── route.ts                     # GET list (by book/tag), POST create (+ embed)
    │       │   └── [highlightId]/route.ts       # PATCH note/color/tags (+ re-embed), DELETE highlight
    │       ├── tags/
    │       │   ├── route.ts                     # GET list, POST create
    │       │   └── [tagId]/route.ts             # DELETE tag
    │       ├── search/route.ts                  # GET cross-book FTS search (book_chunks + highlights)
    │       ├── ai/
    │       │   ├── chat/route.ts                # POST streaming single-book or library-wide RAG chat
    │       │   ├── explain/route.ts             # POST streaming spoiler-free selection explain / translate
    │       │   ├── summarize/route.ts           # POST streaming chapter summary
    │       │   ├── catch-up/route.ts            # POST streaming spoiler-free "Catch Me Up" recap
    │       │   └── conversations/
    │       │       ├── route.ts                 # GET conversation list
    │       │       └── [conversationId]/route.ts # GET messages, DELETE conversation
    │       ├── reading-sessions/
    │       │   └── heartbeat/route.ts           # POST active reading duration increment
    │       ├── stats/route.ts                   # GET aggregated metrics + 365-day heatmap
    │       └── settings/route.ts                # GET & PATCH user_settings
    ├── components/
    │   ├── ui/                                  # shadcn/ui primitives (button, dialog, drawer, tabs, badge, etc.)
    │   ├── layout/
    │   │   ├── AppSidebar.tsx                   # Desktop warm-editorial navigation sidebar
    │   │   ├── MobileBottomNav.tsx              # Mobile bottom tab bar
    │   │   ├── LocaleToggle.tsx                 # zh / en switcher
    │   │   └── SetupBanner.tsx                  # Friendly missing-env setup checklist
    │   ├── library/
    │   │   ├── BookCard.tsx                     # Cover, progress bar, status, AI index badge & trigger
    │   │   ├── UploadDropzone.tsx               # Drag-drop EPUB/PDF upload + client metadata extraction
    │   │   ├── MetadataEnrichModal.tsx          # Edit metadata + Google Books / Open Library search
    │   │   └── IndexProgressModal.tsx           # Client-side indexing queue progress, pause & retry
    │   ├── discover/
    │   │   ├── TechFeedView.tsx                 # Bilingual Tech/AI feed, filters, bookmarks toggle & external links
    │   │   ├── FeedSourceManagerModal.tsx       # Built-in toggles + custom RSS subscription manager
    │   │   ├── DailyDigestCard.tsx              # On-demand cached AI Daily Digest card
    │   │   └── BookPicksAndWishlistView.tsx     # Top: AI Book Picks; Bottom: Wishlist (AI + manual search)
    │   ├── reader/
    │   │   ├── ReaderShell.tsx                  # Zero-Chrome ↔ 2-Panel ↔ 3-Panel + mobile Bottom Sheet orchestrator
    │   │   ├── FoliateReaderView.tsx            # foliate-js EPUB renderer (dynamic ssr:false)
    │   │   ├── PdfReaderView.tsx                # PDF.js renderer + Paper/Sepia/Dark tinting layer
    │   │   ├── ReaderToolbar.tsx                # Theme, typography, PDF tint toggle, layout & Catch Me Up trigger
    │   │   ├── ReaderTocPanel.tsx               # Left panel: TOC, book highlights, tag filters
    │   │   ├── SelectionPopover.tsx             # Floating 4-color highlight + Note + AI Explain/Translate menu
    │   │   └── ReaderAiPanel.tsx                # Right panel / mobile Bottom Sheet AI co-reading studio
    │   ├── notes/
    │   │   ├── HighlightCard.tsx                # Colored quote, note, tags & jump-to-book button
    │   │   ├── TagManager.tsx                   # Tag pills & creation
    │   │   └── GlobalSearchBar.tsx              # Cross-book FTS search UI
    │   ├── ai/
    │   │   ├── ChatMessageList.tsx              # Markdown + clickable inline CitationChip renderer
    │   │   └── CitationChip.tsx                 # [Book · Ch/Page] clickable pill triggering jump + flash
    │   └── stats/
    │       ├── ReadingMetricsCards.tsx          # Summary KPI cards
    │       └── ReadingHeatmap.tsx               # 365-day calendar heatmap
    ├── lib/
    │   ├── env.ts                               # Typed env validation & missing-config detector
    │   ├── i18n/
    │   │   └── config.ts                        # next-intl locale config (zh default, en)
    │   ├── supabase/
    │   │   ├── client.ts                        # Browser Supabase client
    │   │   ├── server.ts                        # Server Supabase SSR client
    │   │   └── middleware.ts                    # Session refresh helper
    │   ├── security/
    │   │   ├── allowlist.ts                     # ALLOWED_EMAILS checker
    │   │   └── ssrf.ts                          # URL/DNS SSRF validator for custom RSS feeds
    │   ├── reader/
    │   │   ├── adapter.ts                       # ReaderAdapter TypeScript interface
    │   │   ├── locator.ts                       # Locator encode/decode & validation
    │   │   ├── chunker.ts                       # Semantic 500-800 char chunking with progress_pct
    │   │   ├── epub-extractor.ts                # Client-side metadata & chunk extraction via foliate-js
    │   │   └── pdf-extractor.ts                 # Client-side metadata & chunk extraction via pdfjs-dist
    │   ├── ai/
    │   │   ├── provider.ts                      # Vercel AI SDK multi-provider factory (Gemini/OpenAI/DeepSeek/OpenRouter)
    │   │   ├── embeddings.ts                    # 768-dim Gemini embedding helper with retry
    │   │   ├── prompts.ts                       # Grounded citation, spoiler-free Catch Me Up & summary prompts
    │   │   └── citations.ts                     # [cite:<id>] parser & citation manifest builder
    │   ├── book-sources/
    │   │   └── metadata.ts                      # Google Books + Open Library enrichment & wishlist search client
    │   ├── discover/
    │   │   ├── presets.ts                       # Built-in bilingual HN + tech RSS presets
    │   │   ├── rss.ts                           # SSRF-guarded RSS 2.0 / Atom XML parser (fast-xml-parser)
    │   │   ├── hackernews.ts                    # Hacker News official Firebase API client
    │   │   ├── aggregator.ts                    # Concurrent feed aggregation + 15-min TTL cache
    │   │   └── ai-discover.ts                   # On-demand Daily Digest & metadata-verified AI Book Picks
    │   └── api/
    │       ├── errors.ts                        # Standard error envelope & AppError class
    │       └── schemas.ts                       # Shared zod request/response schemas
    └── types/
        └── domain.ts                            # Canonical TS interfaces (Book, Highlight, Locator, Chunk, Citation)
```
