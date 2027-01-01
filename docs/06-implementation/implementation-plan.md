# Live Implementation Plan & Milestone Tracker — ebooks-reader

> **How to Use This Tracker:**
> Read this file at the start of every implementation session. Work strictly one milestone at a time (`M0` → `M5`), check off completed tasks (`- [x]`), run the milestone's exact Definition of Done commands, and append a dated row to the **Progress & Decision Log** before moving on.
>
> **Git & GitHub Workflow Rule:**
> 1. Initialize Git in `M0` with a strict `.gitignore` that excludes `.env.local`, `.env`, `node_modules/`, `.next/`, and test artifacts. **Never commit secrets or real API keys.**
> 2. After EVERY milestone passes its full Definition of Done checks, create a clean Conventional Commit (e.g., `feat(m0): scaffold foundation, warm editorial theme, i18n, and supabase schema`) and push to the configured remote (if a remote is attached).
> 3. If a milestone changes any table, column, RLS policy, or API route, update `docs/02-design/database-schema.md`, `docs/02-design/api-contract.md`, and `docs/02-design/openapi.yaml` in the same commit.

---

## Milestone Progress Summary

| Milestone | Scope | Target Spec Docs | Status |
| :--- | :--- | :--- | :--- |
| **M0** | Project Foundation, Warm Editorial Theme, i18n, Supabase Schema & Auth | `sdd.md`, `database-schema.md`, `ui-ux-wireframes.md`, `ADR-0001` | Completed |
| **M1** | Hybrid Book Ingestion (Upload, Gutendex, OPDS, Enrichment & Bookshelf) | `api-contract.md`, `openapi.yaml`, `srs.md` (`FR-ING-*`) | Completed |
| **M2** | Unified Reader (`foliate-js` + `PDF.js`), PDF Tinting, 3-Panel, Highlights & FTS | `sdd.md`, `ui-ux-wireframes.md`, `ADR-0002` | Completed |
| **M3** | On-Demand RAG Indexing, Citations, Spoiler-Free AI & Multi-Provider | `api-contract.md`, `ADR-0003`, `ADR-0004`, `ADR-0005` | Completed |
| **M4** | Reading Analytics Dashboard, 365-Day Heatmap & Responsive Polish | `ui-ux-wireframes.md`, `srs.md` (`FR-STAT-*`) | Completed |
| **M5** | QA Verification Suite, Security/RLS Audit & Vercel Deployment Readiness | `test-plan.md`, `test-cases.md`, `runbook.md` | Completed |
| **M6** | Discover Hub Overhaul (Remove Gutendex/OPDS; Bilingual Tech/AI Feed, Custom RSS, Bookmarks, On-Demand AI Digest, AI Book Picks & Wishlist) | `sdd.md`, `database-schema.md`, `api-contract.md`, `openapi.yaml`, `srs.md` (`FR-DISC-*`) | Completed |

---

## Milestone 0 (`M0`): Foundation, Warm Editorial Design System, i18n, Schema & Auth

### Backend & Database
- [x] **M0.1** Initialize Next.js 15 (App Router, TypeScript, Tailwind CSS v4, ESLint, Vitest) and shadcn/ui primitives in repository root.
- [x] **M0.2** Create `.env.example`, `.gitignore`, and typed env/readiness helper (`src/lib/env.ts`) + `GET /api/health`.
- [x] **M0.3** Write `supabase/migrations/0001_initial_schema.sql` containing all 9 tables, `user_id` FKs, universal RLS policies, private `books` Storage bucket policies, HNSW `vector(768)` indexes, GIN FTS indexes, and the 3 RPC functions (`match_book_chunks`, `match_library_knowledge`, `search_library_fts`).
- [x] **M0.4** Implement Supabase SSR helpers (`src/lib/supabase/{client,server,middleware}.ts`), `ALLOWED_EMAILS` guard (`src/lib/security/allowlist.ts`), `src/middleware.ts`, and `/auth/callback`.
- [x] **M0.5** Implement standard error envelope (`src/lib/api/errors.ts`), shared domain types (`src/types/domain.ts`), and `GET`/`PATCH /api/settings`.

### Frontend & UI
- [x] **M0.6** Configure `next-intl` with `messages/zh.json` (default) and `messages/en.json` + live `LocaleToggle`.
- [x] **M0.7** Define Warm Editorial CSS tokens (`Light Paper`, `Sepia`, `Dark Studio`, 4 highlight swatches, `citation-pulse` keyframes) in `src/app/globals.css` and fonts in `src/app/layout.tsx`.
- [x] **M0.8** Build `/login`, `SetupBanner` (when Supabase/AI keys are missing locally), responsive dashboard layout (`AppSidebar` + `MobileBottomNav`), and `/library` empty state.

### Tests & Verification
- [x] **M0.9** Write unit tests for `allowlist.ts`, `errors.ts`, and `/api/health` (`TC-AUTH-02`).

**Definition of Done (`M0`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` all pass with exit code `0`.
- Visiting `http://localhost:3000` cleanly renders the localized Warm Editorial UI and setup checklist even before `.env.local` keys are populated.
- Commit milestone (`feat(m0): ...`) and push if remote configured.

---

## Milestone 1 (`M1`): Hybrid Book Ingestion, Discovery & Bookshelf

### Backend & API
- [x] **M1.1** Implement SSRF URL/DNS validator (`src/lib/security/ssrf.ts`) with unit tests covering loopback, RFC1918, link-local, and non-HTTP schemes (`TC-SEC-01`).
- [x] **M1.2** Implement `POST /api/books/upload-url`, `GET`/`POST /api/books`, `GET`/`PATCH`/`DELETE /api/books/[bookId]`, and `GET /api/books/[bookId]/download-url`.
- [x] **M1.3** Implement Gutendex proxy (`GET /api/discover/gutendex`), OPDS Atom/XML proxy (`GET /api/discover/opds`), and SSRF-guarded server-side importer (`POST /api/discover/import`).
- [x] **M1.4** Implement Google Books + Open Library metadata enrichment (`POST /api/books/[bookId]/enrich`).

### Frontend & UI
- [x] **M1.5** Build `UploadDropzone` with client-side format/size validation, cover/title/author extraction, and direct signed-URL upload to Supabase Storage (`index_status = 'none'`).
- [x] **M1.6** Build `/library` bookshelf grid (`BookCard`, status/format/index filters, search bar, `MetadataEnrichModal`, delete confirmation).
- [x] **M1.7** Build `/discover` page (`GutendexBrowser` + `OpdsBrowser` with nested feed navigation and one-click import).

### Tests & Verification
- [x] **M1.8** Write unit & mocked API tests for `opds.ts`, `gutendex.ts`, `metadata.ts`, upload validation, and SSRF guard (`TC-ING-01`..`TC-ING-05`, `TC-SEC-01`).

**Definition of Done (`M1`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` pass cleanly.
- Uploading an EPUB/PDF or importing via Gutendex creates a book in `/library` with `index_status = 'none'` and `0` embedding calls.
- Commit milestone (`feat(m1): ...`) and push.

---

## Milestone 2 (`M2`): Unified Reader, PDF Tinting, 3-Panel Studio, Highlights & FTS

### Core Reader Abstraction
- [x] **M2.1** Implement `Locator` codec (`src/lib/reader/locator.ts`) and `ReaderAdapter` interface (`src/lib/reader/adapter.ts`).
- [x] **M2.2** Build `FoliateReaderView` (`foliate-js` loaded via `next/dynamic(..., { ssr: false })`) supporting TOC, CFI navigation, paginated/scrolled layout, typography theming, highlight rendering, and `flashHighlight` pulse animation.
- [x] **M2.3** Build `PdfReaderView` (`pdfjs-dist`) with selectable text layer, page navigation, **PDF paper/sepia/dark CSS tinting** + per-session tint toggle, highlight overlays, and scanned-PDF read-only fallback.

### Reader Workspace & Highlights/Search
- [x] **M2.4** Build `ReaderShell`, `ReaderToolbar`, `ReaderTocPanel`, and `SelectionPopover` supporting **Zero-Chrome ↔ 2-Panel ↔ 3-Panel** switching (`F` shortcut) on desktop and **tap-zone pagination + swipeable Bottom Sheet** on `< 1024px` viewports.
- [x] **M2.5** Wire debounced (`2s`) + `pagehide` cross-device reading position sync (`PATCH /api/books/[bookId]`) and persisted `theme_prefs` (`PATCH /api/settings`).
- [x] **M2.6** Implement Highlights, Tags & Cross-Book FTS APIs (`/api/highlights`, `/api/highlights/[highlightId]`, `/api/tags`, `/api/tags/[tagId]`, `/api/search`).
- [x] **M2.7** Build `/notes` page (`HighlightCard`, `TagManager`, `GlobalSearchBar`) with click-to-jump (`/read/[bookId]?jump=<locator>`) triggering 2.5s warm amber pulse flash.

### Tests & Verification
- [x] **M2.8** Add unit & integration tests for `locator.ts`, highlights/tags CRUD, and FTS search (`TC-RDR-01`, `TC-NOTE-01`, `TC-NOTE-03`).

**Definition of Done (`M2`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` pass cleanly.
- EPUB (`foliate-js`) and PDF (`PDF.js` with paper tinting) both render without SSR errors; highlights persist and jump-back pulse animation works from `/notes`.
- Commit milestone (`feat(m2): ...`) and push.

---

## Milestone 3 (`M3`): On-Demand RAG Indexing & Spoiler-Free AI Co-Reading Studio

### Indexing & AI Backend
- [x] **M3.1** Build client-side semantic chunker (`src/lib/reader/chunker.ts`) + EPUB/PDF extractors (`epub-extractor.ts`, `pdf-extractor.ts`) computing `chunk_index`, `chapter_title`, `progress_pct` (`0..1`), `locator`, and zero-text scanned PDF detection.
- [x] **M3.2** Implement Vercel AI SDK multi-provider factory (`src/lib/ai/provider.ts`: Gemini default + OpenAI / DeepSeek / OpenRouter), 768-dim Gemini embeddings (`src/lib/ai/embeddings.ts`), prompts (`prompts.ts`), and `[cite:<id>]` parser (`citations.ts`).
- [x] **M3.3** Implement `POST`/`DELETE /api/books/[bookId]/index` (idempotent 20-chunk batch upsert + `index_progress` updates) and highlight embedding sync on highlight create/update.
- [x] **M3.4** Implement streaming SSE routes: `/api/ai/chat` (single-book + cross-library), `/api/ai/explain` (spoiler-free), `/api/ai/summarize`, `/api/ai/catch-up` (database-enforced `progress_pct <= currentProgressPct`), and `/api/ai/conversations/*`.

### Frontend AI Studio
- [x] **M3.5** Build `IndexProgressModal` / badge trigger on `BookCard` and inside `ReaderAiPanel` with rate-limited batch queue, exponential backoff retry on `429`, and pause/resume.
- [x] **M3.6** Build `ReaderAiPanel`, `ChatMessageList`, and clickable **`CitationChip`** (`[Book · Chapter/Page]`) wired to `ReaderAdapter.goTo` + `flashHighlight` (and cross-book navigation from `/chat`).
- [x] **M3.7** Build `/chat` (cross-library global RAG studio) and `/settings` (AI provider/model selector, locale, default typography).

### Tests & Verification
- [x] **M3.8** Add unit & integration tests for chunker, batch upsert idempotency, spoiler-free `p_max_progress` enforcement, `[cite:<id>]` parsing, scanned PDF guard, and multi-provider factory (`TC-AI-01`..`TC-AI-06`).

**Definition of Done (`M3`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` pass cleanly.
- `TC-AI-03` proves zero chunks with `progress_pct > currentProgressPct` ever enter Catch Me Up or contextual explain prompts.
- Clicking inline citation chips navigates to exact passage and flashes highlight.
- Commit milestone (`feat(m3): ...`) and push.

---

## Milestone 4 (`M4`): Reading Analytics Dashboard, Heatmap & Polish

### Backend & Frontend
- [x] **M4.1** Implement `POST /api/reading-sessions/heartbeat` (atomic daily duration upsert) and `GET /api/stats` (KPI totals + 365-day heatmap).
- [x] **M4.2** Wire visibility-aware active reading heartbeat hook (30s interval, 60s idle pause) inside `ReaderShell`.
- [x] **M4.3** Build `/stats` page (`ReadingMetricsCards` + interactive 365-day `ReadingHeatmap` with localized tooltips and bookshelf status breakdown).
- [x] **M4.4** Polish empty states, loading skeletons, keyboard shortcuts, and mobile/tablet responsive spacing across all pages.

### Tests & Verification
- [x] **M4.5** Add integration tests for heartbeat upsert and `/api/stats` aggregation (`TC-STAT-01`, `TC-STAT-02`).

**Definition of Done (`M4`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` pass cleanly.
- `/stats` renders cleanly on desktop and mobile viewports with accurate reading duration totals and heatmap.
- Commit milestone (`feat(m4): ...`) and push.

---

## Milestone 5 (`M5`): Full QA Verification, Security Audit & Deployment Readiness

### Verification & Polish
- [x] **M5.1** Add minimal test fixtures under `tests/fixtures/` (`sample-en.epub`, `sample-zh.epub`, `sample-text.pdf`, `sample-scanned.pdf`, `sample-opds.xml`) and run full Playwright E2E smoke suite covering Desktop (`1440x900`) and Mobile (`390x844`) (`TC-RDR-02`..`04`, `TC-NOTE-02`, `TC-I18N-01`, `UAT-01`..`UAT-04`).
- [x] **M5.2** Execute Security & Secret Audit: confirm zero server secrets in client bundle (`TC-SEC-02`), confirm RLS enabled on all 9 tables + Storage bucket, confirm `ALLOWED_EMAILS` blocks unauthorized emails.
- [x] **M5.3** Update `README.md`, `CHANGELOG.md`, and `docs/05-user/release-notes.md` with exact final setup & Vercel + Supabase deployment instructions.

**Definition of Done (`M5`):**
- All quantitative exit criteria in `docs/03-testing/test-plan.md` are met (`>= 80%` unit coverage on `src/lib/*`, `0` critical/high defects, `next build` passes).
- Final release commit (`chore(release): prepare v0.1.0`) pushed and tagged.

---

## Milestone 6 (`M6`): Discover Hub Overhaul — Bilingual Tech Feed, AI Daily Digest, AI Book Picks & Wishlist

### Database & Legacy Removal
- [x] **M6.1** Remove Gutendex and OPDS legacy code (`src/app/api/discover/{gutendex,opds,import}`, `src/lib/book-sources/{gutendex,opds}.ts`, `src/components/discover/{GutendexBrowser,OpdsBrowser}.tsx`, and legacy Gutendex/OPDS tests); retain `src/lib/book-sources/metadata.ts` for Bookshelf enrichment and Wishlist book verification.
- [x] **M6.2** Author `supabase/migrations/0003_discover_feed_and_wishlist.sql` creating `discover_feed_sources`, `discover_bookmarks`, `discover_digests`, and `wishlist_items` with universal `user_id` RLS policies, and apply directly via Supabase MCP (`apply_migration`).

### Backend & APIs
- [x] **M6.3** Implement bilingual built-in presets (`src/lib/discover/presets.ts`: HN, The Verge, Ars Technica, OpenAI Blog, 少数派, 阮一峰科技爱好者周刊, 36氪), SSRF-guarded RSS 2.0 / Atom XML parser (`rss.ts`), Hacker News client (`hackernews.ts`), and 15-minute cached concurrent aggregator (`aggregator.ts`).
- [x] **M6.4** Implement feed, source management, and independent bookmark routes: `GET /api/discover/feed`, `GET`/`POST /api/discover/sources`, `PATCH`/`DELETE /api/discover/sources/[sourceId]`, `GET`/`POST /api/discover/bookmarks`, and `DELETE /api/discover/bookmarks/[bookmarkId]`.
- [x] **M6.5** Implement on-demand AI Daily Digest (`GET`/`POST /api/discover/digest` with per-day/locale DB cache) and metadata-verified AI Book Picks (`POST /api/discover/book-picks` + `GET /api/discover/book-search`) in `src/lib/discover/ai-discover.ts`.
- [x] **M6.6** Implement Wishlist CRUD routes (`GET`/`POST /api/wishlist`, `PATCH`/`DELETE /api/wishlist/[itemId]`).

### Frontend & i18n
- [x] **M6.7** Rebuild `/discover` with 2 tabs (`TechFeedView` with language/source/search/bookmark filters, `FeedSourceManagerModal`, `DailyDigestCard`; and `BookPicksAndWishlistView` split into top AI Book Picks + bottom Wishlist with manual search). News opens in a new tab and never touches `/library`.
- [x] **M6.8** Update `messages/zh.json`, `messages/en.json`, `BookshelfView.tsx` empty-state CTA, and domain types (`src/types/domain.ts`, `src/lib/api/schemas.ts`).

### Tests & Verification
- [x] **M6.9** Add unit & integration tests covering RSS/Atom & HN parsers, 15-min aggregator cache, SSRF guard on custom RSS, independent bookmarks, on-demand digest caching, AI book picks enrichment, and Wishlist CRUD (`TC-DISC-01`..`TC-DISC-05`).

**Definition of Done (`M6`):**
- `npm run typecheck && npm run lint && npm test -- --run && npm run build` all pass with exit code `0`.
- `0003_discover_feed_and_wishlist.sql` applied cleanly in Supabase with RLS verified on all 4 new tables.
- Commit milestone (`feat(m6): ...`) cleanly.

---

## Progress & Decision Log

| Date | Milestone | Event / Decision | Notes |
| :--- | :--- | :--- | :--- |
| `2026-12-30` | Pre-M0 | Completed `/grill-me` requirements interview & generated full AI-ready SDLC documentation suite (`docs/01-planning` through `docs/06-implementation`). | Project named `ebooks-reader` at `C:\Users\Tan Choon Da\Documents\self project\ebooks-reader`. |
| `2026-12-31` | M0 | Completed M0.1–M0.9: Next.js 15 + Tailwind CSS v4 + shadcn/ui + `next-intl` (`zh` default / `en`) + Warm Editorial tokens (`Light Paper`/`Sepia`/`Dark Studio`) + `0001_initial_schema.sql` (9 tables, RLS, `books` Storage bucket, HNSW/GIN indexes, 3 RPCs) + Supabase SSR & `ALLOWED_EMAILS` guard + `/api/health` + `/api/settings` + `/login` + `SetupBanner` + responsive dashboard shell & `/library` empty state + 12 unit tests (`TC-AUTH-02`). | All DoD checks passed (`typecheck`, `lint`, `vitest --run` 12/12, `next build`, and live `localhost:3000` unconfigured smoke check). |
| `2026-12-31` | M1 | Completed M1.1–M1.8: SSRF URL/DNS/redirect validator (`ssrf.ts`), full Books CRUD + signed upload/download URLs + Google Books/Open Library enrichment, Gutendex & OPDS Atom/XML proxies + SSRF-guarded server importer, client-side EPUB metadata/cover extraction (`JSZip`) + `UploadDropzone`, `/library` bookshelf grid (`BookCard`, filters, `MetadataEnrichModal`, delete dialog), `/discover` (`GutendexBrowser` + `OpdsBrowser`), and 13 new unit/API tests (`TC-SEC-01`, `TC-ING-01`..`TC-ING-05`). | All DoD checks passed (`typecheck`, `lint`, `vitest --run` 25/25, `next build`, and live `localhost:3000` smoke check). |
| `2027-01-01` | M2 | Completed M2.1–M2.8: `Locator` codec & unified `ReaderAdapter`, `FoliateReaderView` (`foliate-js` client-only dynamic import), `PdfReaderView` (`pdfjs-dist` + `public/pdf.worker.min.mjs` + paper/sepia/dark CSS tinting + scanned-PDF notice), `ReaderShell`/`ReaderToolbar`/`ReaderTocPanel`/`SelectionPopover` (Zero-Chrome ↔ 2P ↔ 3P + `F` shortcut + mobile tap-zones & swipeable Bottom Sheet + 2s debounced/`pagehide` sync), Highlights/Tags/FTS APIs, `/notes` page with click-to-jump + 2.5s amber pulse, and 7 new tests (`TC-RDR-01`, `TC-NOTE-01`, `TC-NOTE-03`). | All DoD checks passed (`typecheck`, `lint`, `vitest --run` 32/32, `next build` with zero SSR errors, and live `localhost:3000` smoke check). |
| `2027-01-01` | M3 | Completed M3.1–M3.8: Client semantic chunker & EPUB/PDF extractors (with zero-text scanned PDF detection), Vercel AI SDK multi-provider factory (`gemini`/`openai`/`deepseek`/`openrouter`) + locked 768-dim Gemini embeddings, grounded prompts & `[cite:<id>]` parser, idempotent 20-chunk `/api/books/[bookId]/index` + highlight embedding sync, SSE streaming routes (`/api/ai/chat`, `/explain`, `/summarize`, `/catch-up`, `/conversations/*`) with database-enforced `p_max_progress` spoiler cap, `IndexProgressModal` (pause/resume & 429 backoff), `CitationChip` + `ChatMessageList` + `ReaderAiPanel`, `/chat` global RAG studio, `/settings` multi-provider config, and 7 new tests (`TC-AI-01`..`TC-AI-06`). | All DoD checks passed (`typecheck`, `lint`, `vitest --run` 39/39, `next build` 27/27 routes, and live `localhost:3000` smoke check). |
| `2027-01-01` | M4 | Completed M4.1–M4.5: Atomic heartbeat RPC (`0002_reading_session_heartbeat_rpc.sql`, documented in `database-schema.md`), `POST /api/reading-sessions/heartbeat`, `GET /api/stats` + `aggregate.ts`, visibility/idle-aware `useReadingHeartbeat` hook (30s interval, 60s idle pause, `pagehide` flush) wired in `ReaderShell`, `/stats` dashboard (`ReadingMetricsCards` + interactive 365-day `ReadingHeatmap`), loading skeletons & `/` search shortcut polish, and 4 new tests (`TC-STAT-01`, `TC-STAT-02`). | All DoD checks passed (`typecheck`, `lint`, `vitest --run` 43/43, `next build` 29/29 routes, and live `localhost:3000/stats` smoke check). |
| `2027-01-01` | M5 | Completed M5.1–M5.3 & `v0.1.0` Release Readiness: generated QA fixtures under `tests/fixtures/` (`sample-en.epub`, `sample-zh.epub`, `sample-text.pdf`, `sample-scanned.pdf`, `sample-opds.xml`, mock JSONs), added Security/RLS/Secret Hygiene audit (`TC-SEC-02`), Playwright Desktop (`1440x900`) + Mobile (`390x844`) E2E smoke suite (fixing mobile `TabsList` horizontal overflow on `/discover`), GitHub Actions CI workflow (`.github/workflows/ci.yml`), boosted `src/lib/*` coverage to `> 82%`, and finalized `README.md`, `CHANGELOG.md`, and `docs/05-user/release-notes.md`. | All quantitative exit criteria met (`typecheck`, `lint`, `vitest --coverage` 57/57 & `82.89%` line coverage, `next build`, Playwright E2E 6/6 Desktop+Mobile pass); tagged `v0.1.0`. |
| `2027-01-01` | Pre-M6 | Completed `/grill-me` design interview for Discover Hub Overhaul (`M6`) and updated the full SDLC documentation suite (`01-planning` through `06-implementation`) ahead of code changes. | Replaces Gutendex/OPDS with bilingual Tech/AI News Feed (external links, custom RSS, independent bookmarks, on-demand cached AI Daily Digest) + AI Book Picks & Wishlist (4 new RLS tables in `0003_discover_feed_and_wishlist.sql`). |
| `2027-01-01` | M6 | Completed M6.1–M6.9: removed Gutendex/OPDS legacy code; created & applied `0003_discover_feed_and_wishlist.sql` via Supabase MCP (`discover_feed_sources`, `discover_bookmarks`, `discover_digests`, `wishlist_items`, all RLS-verified); implemented bilingual presets, SSRF-guarded RSS/Atom parser, HN client, 15-min cached aggregator, on-demand cached AI Daily Digest, metadata-verified AI Book Picks, 10 new API routes (`/api/discover/*` + `/api/wishlist/*`), rebuilt `/discover` 2-tab UI + i18n, and added unit/security/fixture tests (`TC-DISC-01`..`05`). | Zero new npm dependencies; all DoD gates passed (`typecheck`, `lint`, `vitest --run` 21 files / 63 tests, `next build` 33/33 routes). |
