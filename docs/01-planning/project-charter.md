# Project Charter — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Project Name** | `ebooks-reader` |
| **Document ID** | `DOC-01-CHARTER` |
| **Version** | `1.1.0` |
| **Status** | Approved |
| **Date** | `2027-01-01` |
| **Owner** | Personal Knowledge Base Creator (Primary User) |

---

## 1. Executive Summary & Problem Statement

Digital readers today are fragmented across three separate silos:
1. **Pure ebook readers** (Apple Books, Kindle) deliver comfortable paper-like reading but offer weak cross-book search, minimal note organization, and no cross-library AI reasoning.
2. **AI chat-with-PDF web apps** treat books as flat documents, lack refined long-form EPUB/PDF typography, frequently hallucinate without verifiable inline jump-back citations, and leak spoilers from unread chapters.
3. **Heavy PKM tools** (Obsidian, Notion) require manual highlight export pipelines and are clunky for mobile/tablet book reading.

**ebooks-reader** solves this by uniting a warm-editorial cloud ebook reader (`foliate-js` + `PDF.js`), a structured multi-color highlight and tag vault, and a cost-conscious, database-enforced spoiler-free AI co-reading studio (`pgvector` + Vercel AI SDK) in a single responsive web application deployable on Vercel and Supabase free tiers.

---

## 2. Measurable Goals & Success Criteria

| Goal ID | Objective | Measurable Success Criterion |
| :--- | :--- | :--- |
| **G-1** | Seamless cross-device reading | Upload an EPUB or text-layer PDF and resume the exact CFI/page location across desktop and mobile browsers within `< 2s` sync latency. |
| **G-2** | Unified warm-editorial reading UX | Support Light Paper, Sepia (including PDF paper tinting), and Dark modes, plus Zero-Chrome ↔ 3-Panel switching on desktop and tap-pagination + Bottom Sheet on mobile. |
| **G-3** | Verifiable AI co-reading (Zero-Hallucination UX) | 100% of RAG answers cite source chunks using clickable inline citation chips that navigate directly to the book passage and trigger a highlight pulse animation. |
| **G-4** | Zero-spoiler contextual AI | Database-level filtering (`progress_pct <= current_progress_pct`) ensures `0%` spoiler leakage during "Catch Me Up" recaps and contextual concept explanations. |
| **G-5** | Free-tier cost & quota resilience | On-demand per-book client-side indexing keeps upload instantaneous (`0` embedding tokens used until requested) and operates comfortably within Supabase 1 GB Storage + Vercel Hobby + Gemini free/low-cost quotas. |
| **G-6** | Zero-refactor multi-user readiness | Every table enforces `user_id` + Supabase RLS from Day 1 so Phase 2 small-circle invite-only access requires no database schema migration. |

---

## 3. Scope Boundaries

### In Scope (V1 MVP — `v0.1.0`)
- Single-user private cloud deployment (email allowlist, public signup disabled) with full multi-user `user_id` + RLS foundation.
- Local drag-and-drop upload for `.epub` and text-layer `.pdf` (scanned image PDFs remain readable page-by-page without automatic OCR), plus **Google Books / Open Library** metadata & cover enrichment.
- Dedicated **Discover Hub (`/discover`)** kept strictly separate from the Bookshelf: bilingual Chinese/English **Tech & AI News Feed** (built-in Hacker News & curated RSS + user-managed custom RSS feeds, external-link reading, independent news bookmarks, and on-demand cached **AI Daily Digest**) plus **AI Book Picks & Book Wishlist** (metadata-verified recommendations and manual wishlist search). *(Replaces the original `v0.1.0` Gutendex/OPDS public-domain catalog.)*
- Unified `ReaderAdapter` (`foliate-js` for EPUB + `PDF.js` for PDF), PDF paper/sepia/dark tinting, typography controls, and cross-device reading position sync.
- Desktop Zero-Chrome ↔ 2-Panel ↔ 3-Panel toggle; mobile/tablet touch tap-pagination, compact selection bar, and Bottom Sheet drawer.
- 4-color highlights, notes, tags, cross-book tag aggregation, PostgreSQL full-text search, and click-to-jump with pulse animation.
- On-demand client-side text extraction & rate-limited batch `pgvector` indexing with live progress badge (`none` / `indexing` / `ready` / `failed`).
- Selection explain/translate, chapter summaries, spoiler-free "Catch Me Up" recap, and single-book + cross-library RAG chat (combining indexed book chunks and user highlights) with clickable inline citations.
- Multi-provider AI configuration via Vercel AI SDK (Gemini default; switchable to OpenAI, DeepSeek, OpenRouter).
- Reading analytics dashboard: book status (`want` / `reading` / `finished`), active reading duration heartbeat, and yearly reading heatmap.
- Bilingual UI via `next-intl` (Simplified Chinese default, English toggle).

### Out of Scope (Deferred to V2+ — `v0.2.0+`)
- Markdown / Obsidian / Notion one-click highlight export.
- Automatic or per-page OCR for scanned image PDFs.
- Public SaaS registration, billing, per-user token quotas, and invite-code redemption UI (Phase 2 small-circle expansion).
- Cloudflare R2 / S3 storage adapter swap (when library exceeds Supabase 1 GB free storage).
- Spaced-repetition flashcards, mind-map canvases, audio podcast overviews, and additional ebook formats (MOBI, AZW3, CBZ).

---

## 4. Budget & Operational Cost Estimate

| Service | Tier | Included Quota | Expected Monthly Cost (V1 Personal) |
| :--- | :--- | :--- | :--- |
| **Vercel** | Hobby (Free) | 100 GB bandwidth, Serverless Functions | `$0` |
| **Supabase** | Free | 500 MB PostgreSQL (`pgvector`), 1 GB Storage, 50K MAU Auth | `$0` |
| **Google Gemini API** | Free / Pay-as-you-go | Free tier RPM/RPD for personal reading & on-demand embeddings | `$0 – $3` |
| **Optional LLMs (OpenAI / DeepSeek / OpenRouter)** | Pay-as-you-go | Only billed if switched in Settings | `$0 – $5` |
| **Total Estimated Monthly Run Cost** | — | — | **`$0 – $8 / month`** |

---

## 5. High-Level Milestone Timeline

| Milestone | Scope | Target Effort |
| :--- | :--- | :--- |
| **M0** | Project foundation, Warm Editorial design system, i18n, Supabase SQL schema & allowlist auth | 1–2 sessions |
| **M1** | Book ingestion (Local upload, Google Books / Open Library enrichment & bookshelf) | 1–2 sessions |
| **M2** | Unified reader (`foliate-js` + `PDF.js`), PDF tinting, 3-panel toggle, highlights, tags & cross-book FTS | 2–3 sessions |
| **M3** | On-demand client-side RAG indexing, spoiler-free AI studio, citations & multi-provider switching | 2–3 sessions |
| **M4** | Reading analytics dashboard, yearly heatmap & mobile/tablet UX polish | 1 session |
| **M5** | Automated tests, security/RLS audit & Vercel + Supabase production deployment verification | 1 session |
| **M6** | Discover Hub overhaul: remove Gutendex/OPDS; add bilingual Tech/AI RSS + HN feed, custom RSS manager, independent news bookmarks, on-demand AI Daily Digest, and AI Book Picks + Wishlist | 1–2 sessions |

---

## 6. Risks & Mitigations

| Risk ID | Risk Description | Likelihood | Impact | Mitigation Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **R-1** | Large EPUB/PDF parsing exceeds Vercel Serverless timeout (10s) or 4.5 MB body limit. | High | High | Upload raw files directly to Supabase Storage via signed URLs; run EPUB/PDF text extraction and chunking in the browser (`foliate-js` / `PDF.js`), then send small batches (20 chunks/request) to `/api/books/{bookId}/index`. |
| **R-2** | Embedding dimension mismatch when user switches AI providers. | Medium | High | Lock `book_chunks.embedding` and `highlights.embedding` to Gemini `768`-dim vectors in V1; multi-provider switching in Settings applies to Chat/Summary LLMs while embeddings remain consistent unless an explicit re-index is triggered. |
| **R-3** | `foliate-js` SSR incompatibility or bundling issues in Next.js App Router. | Medium | Medium | Isolate `foliate-js` strictly behind `next/dynamic(..., { ssr: false })` and the `ReaderAdapter` interface; pin a verified ESM distribution or vendored module under `src/lib/reader/`. |
| **R-4** | CORS failures, slow third-party RSS feeds, or SSRF risks when fetching external feeds in browser. | High | Medium | Route all Hacker News and RSS/Atom fetching through authenticated Next.js server-side proxy routes (`/api/discover/*`) with SSRF URL/DNS validation, per-source timeouts, and 15-minute server-side caching. |
| **R-5** | Free-tier Gemini API rate limits (RPM/TPM) during full-book indexing. | Medium | Medium | On-demand manual indexing + client-side batch queue (20 chunks/batch) with exponential backoff retry and resumable `index_progress` persistence. |
| **R-6** | PDF dark/sepia CSS filters degrading readability on image-heavy pages. | Low | Medium | Apply `mix-blend-mode: multiply` for Sepia and `invert(0.88) hue-rotate(180deg)` for Dark with a quick toggle in Theme Controls to disable PDF tinting per document. |
