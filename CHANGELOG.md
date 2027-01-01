# Changelog

All notable changes to **ebooks-reader** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2027-01-01

### Added
- **Foundation, Warm Editorial Theme, i18n & Security (M0):**
  - Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui primitives, ESLint, and Vitest.
  - Warm Editorial design system tokens (`Light Paper`, `Warm Sepia`, `Dark Studio`), 4-color highlight swatches, PDF paper-tinting CSS rules, and 2.5s `citation-pulse` animation.
  - Bilingual UI via `next-intl` defaulting to Simplified Chinese (`zh`) with instant English (`en`) switching.
  - Supabase schema (`0001_initial_schema.sql`) with 9 RLS-protected tables, private `books` Storage bucket policies, `pgvector` 768-dim HNSW indexes, GIN FTS indexes, and 3 `SECURITY INVOKER` RPCs.
  - Allowlisted email authentication (`ALLOWED_EMAILS`), `/auth/callback`, `SetupBanner` for unconfigured local preview, `/api/health`, and `/api/settings`.
- **Hybrid Book Ingestion, Discovery & Bookshelf (M1):**
  - SSRF URL/DNS/redirect validator (`src/lib/security/ssrf.ts`) with 15s timeout and 100 MB streaming cap.
  - Direct signed-URL upload (`UploadDropzone`) with client-side EPUB metadata/cover extraction (`JSZip`), zero automatic AI embedding calls on upload, and full Books CRUD.
  - Project Gutenberg (`Gutendex`) and custom OPDS Atom/XML catalog browser (`/discover`) with one-click SSRF-guarded import.
  - Google Books + Open Library fallback metadata enrichment (`MetadataEnrichModal`) and responsive `/library` bookshelf grid.
- **Unified Dual-Engine Reader, Highlights & Cross-Book FTS (M2):**
  - Format-agnostic `ReaderAdapter` and `Locator` base64url codec.
  - Client-only `FoliateReaderView` (`foliate-js`) for EPUB and `PdfReaderView` (`pdfjs-dist`) for PDF with selectable text layer, **PDF paper/sepia/dark CSS tinting** toggle, and scanned-PDF notice.
  - Desktop **Zero-Chrome ↔ 2-Panel ↔ 3-Panel** switching (`F` shortcut), mobile tap-zone pagination and swipeable Bottom Sheet, plus debounced (`2s`) + `pagehide` progress sync.
  - 4-color highlights, tags, cross-book PostgreSQL FTS search (`/api/search`), and `/notes` knowledge vault with click-to-jump pulse flash.
- **On-Demand RAG Indexing & Spoiler-Free AI Co-Reading Studio (M3):**
  - Client-side semantic chunker (500–800 chars), EPUB/PDF extractors with zero-text scanned PDF guard, and idempotent 20-chunk batch indexing (`POST`/`DELETE /api/books/[bookId]/index`) with pause/resume and `429` exponential backoff.
  - Vercel AI SDK multi-provider factory (`gemini`, `openai`, `deepseek`, `openrouter`), locked 768-dim Gemini embeddings, highlight embedding sync, and SSE streaming endpoints (`/api/ai/chat`, `/explain`, `/summarize`, `/catch-up`, `/conversations/*`).
  - Database-enforced spoiler-free retrieval (`progress_pct <= currentProgressPct`), Anara-style clickable `CitationChip` jump-back, `/chat` cross-library RAG studio, and `/settings` multi-provider configuration page.
- **Reading Analytics, 365-Day Heatmap & QA Release Readiness (M4–M5):**
  - Atomic daily reading heartbeat RPC (`0002_reading_session_heartbeat_rpc.sql`), visibility/idle-aware `useReadingHeartbeat` hook, `/api/stats`, and `/stats` KPI + 365-day heatmap dashboard.
  - Full QA fixture corpus (`tests/fixtures/`), security & client-bundle secret audit (`TC-SEC-02`), GitHub Actions CI workflow, `>= 80%` unit coverage on `src/lib/*`, and Playwright Desktop/Mobile responsive E2E smoke suite.
