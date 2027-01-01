# ebooks-reader

A cloud-synced, warm-editorial personal ebook knowledge base and AI co-reading web application built with **Next.js (App Router)**, **Supabase (`Auth` + `PostgreSQL` + `pgvector` + `Storage`)**, **Vercel AI SDK**, **`foliate-js`**, and **`PDF.js`**. Designed for distraction-free reading on desktop, tablet, and mobile browsers with multi-color highlights, cross-book full-text search, on-demand RAG indexing, clickable inline citations, and database-enforced spoiler-free AI assistance.

## Key Capabilities

- **Hybrid Book Ingestion:** Upload local DRM-free `.epub` and text-layer `.pdf` files, browse and one-click import public-domain books via **Gutendex (Project Gutenberg)** or custom **OPDS** catalogs, and enrich covers/descriptions via **Google Books** and **Open Library**.
- **Unified Dual-Engine Reader (`ReaderAdapter`):** Powered by **`foliate-js`** for EPUB (with clean CFI navigation and future MOBI/AZW3 extensibility) and **`PDF.js`** for PDFs, featuring **PDF paper/sepia/dark tinting** so PDFs visually match warm paper themes.
- **Zero-Chrome ↔ 3-Panel Studio Layout:** Toggle seamlessly between distraction-free paper reading, a 2-panel companion view, and a NotebookLM-style 3-panel research workspace on desktop—plus touch tap-pagination and a swipeable bottom sheet on phones and tablets.
- **Highlights, Notes, Tags & Jump-Back:** 4-color highlights, margin notes, cross-book tag aggregation, PostgreSQL full-text search, and one-click jump back to the exact paragraph with a warm amber pulse animation.
- **On-Demand, Spoiler-Free AI Co-Reading:** Manual per-book indexing (client-side chunking + rate-limited batch `pgvector` upsert to stay free-tier friendly), single-book and library-wide RAG chat with **clickable inline citation chips**, chapter summaries, and **database-enforced spoiler-free "Catch Me Up"** recaps (`progress_pct <= current_progress_pct`).
- **Reading Analytics & Bilingual UI:** Active reading duration tracking, reading status (`want` / `reading` / `finished`), yearly reading heatmap, and instant **Simplified Chinese (default) / English** UI switching.

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript | Full-stack web UI & serverless API route handlers |
| **Styling & UI** | Tailwind CSS v4, shadcn/ui, Lucide Icons | Warm Editorial design system (Light Paper / Sepia / Dark) |
| **Internationalization** | `next-intl` | Bilingual UI (`zh` default, `en` toggle) |
| **Reader Engines** | `foliate-js`, `pdfjs-dist` (`PDF.js`) | Client-side EPUB & PDF rendering, CFI/page navigation, text chunking |
| **Auth, DB & Storage** | Supabase (`Auth`, `PostgreSQL`, `pgvector`, `Storage`) | Email allowlist auth, RLS-isolated tables, 768-dim vector search, 1 GB free file storage |
| **AI Orchestration** | Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`) | Streaming SSE responses; Gemini default + OpenAI / DeepSeek / OpenRouter |
| **Book APIs** | Gutendex, OPDS (`fast-xml-parser`), Google Books, Open Library | Online public-domain ingestion & metadata enrichment |
| **Deployment** | Vercel + Supabase | Zero-ops cloud hosting on free tier |

## Prerequisites

- Node.js `>= 20.11` and `npm >= 10` (or `pnpm >= 9`)
- A free [Supabase](https://supabase.com/) project (with `pgvector` enabled)
- A [Google AI Studio (Gemini)](https://aistudio.google.com/) API key (plus optional OpenAI / DeepSeek / OpenRouter keys)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env.local
# Edit .env.local with your Supabase URL, anon key, ALLOWED_EMAILS, and GOOGLE_GENERATIVE_AI_API_KEY

# 3. Apply Supabase SQL migrations (via Supabase SQL Editor or Supabase CLI)
# Run in order:
#   1) supabase/migrations/0001_initial_schema.sql
#   2) supabase/migrations/0002_reading_session_heartbeat_rpc.sql

# 4. Run development server (renders localized SetupBanner even before keys are populated)
npm run dev

# 5. Run full verification suite (typecheck, lint, unit/API tests with coverage, build, Playwright E2E)
npm run typecheck
npm run lint
npm test -- --run --coverage
npm run build
npm run test:e2e
```

## Deploying to Vercel + Supabase

1. Create a free [Supabase](https://supabase.com/) project and run both SQL migrations under `supabase/migrations/` (`0001_initial_schema.sql` then `0002_reading_session_heartbeat_rpc.sql`) in the Supabase SQL Editor.
2. In **Supabase Dashboard → Authentication → Providers → Email**, create your owner account and disable public signups for V1 private mode.
3. Import this GitHub repository into [Vercel](https://vercel.com/) and configure the environment variables from `.env.example` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ALLOWED_EMAILS`, `GOOGLE_GENERATIVE_AI_API_KEY`, plus optional `OPENAI_API_KEY` / `DEEPSEEK_API_KEY` / `OPENROUTER_API_KEY` / `GOOGLE_BOOKS_API_KEY`).
4. Deploy and verify `https://<your-domain>/api/health` returns `{"ok":true,"configured":{"supabase":true,"gemini":true,...}}`.

## Documentation Index

All architecture, database, API, QA, operational, and milestone specs live under `docs/` following a Single Source of Truth (SSOT) structure. Start at [`docs/README.md`](./docs/README.md).

| Area | Document | Description |
| :--- | :--- | :--- |
| **Hub** | [`docs/README.md`](./docs/README.md) | Master documentation map & SSOT maintenance rules |
| **01 Planning** | [`docs/01-planning/project-charter.md`](./docs/01-planning/project-charter.md) | Vision, measurable goals, V1/V2 scope, budget & risks |
| **01 Planning** | [`docs/01-planning/srs.md`](./docs/01-planning/srs.md) | Formal `FR-*` and `NFR-*` requirements specification |
| **01 Planning** | [`docs/01-planning/product-backlog.md`](./docs/01-planning/product-backlog.md) | Epics & `US-*` user stories with Given/When/Then ACs |
| **02 Design** | [`docs/02-design/sdd.md`](./docs/02-design/sdd.md) | System architecture, pipelines & exact file-level tree |
| **02 Design** | [`docs/02-design/database-schema.md`](./docs/02-design/database-schema.md) | ERD, data dictionary, RLS policies, `pgvector` & RPCs |
| **02 Design** | [`docs/02-design/api-contract.md`](./docs/02-design/api-contract.md) | REST & SSE contracts, error envelope & status codes |
| **02 Design** | [`docs/02-design/openapi.yaml`](./docs/02-design/openapi.yaml) | Machine-readable OpenAPI 3.1.0 specification |
| **02 Design** | [`docs/02-design/ui-ux-wireframes.md`](./docs/02-design/ui-ux-wireframes.md) | Navigation flow, ASCII wireframes & Warm Editorial tokens |
| **03 Testing** | [`docs/03-testing/test-plan.md`](./docs/03-testing/test-plan.md) | Test pyramid, mocking strategy, fixtures & exit criteria |
| **03 Testing** | [`docs/03-testing/test-cases.md`](./docs/03-testing/test-cases.md) | Numbered `TC-*` and `UAT-*` verification matrix |
| **03 Testing** | [`docs/03-testing/bug-report-template.md`](./docs/03-testing/bug-report-template.md) | Standardized defect report template |
| **04 Developer** | [`docs/04-developer/runbook.md`](./docs/04-developer/runbook.md) | Env vars, CI, backup/restore, rollback & troubleshooting |
| **04 Developer** | [`docs/04-developer/adr/README.md`](./docs/04-developer/adr/README.md) | Architecture Decision Records (`ADR-0001` through `ADR-0005`) |
| **05 User** | [`docs/05-user/user-manual.md`](./docs/05-user/user-manual.md) | End-user walkthrough & FAQ |
| **05 User** | [`docs/05-user/release-notes.md`](./docs/05-user/release-notes.md) | Planned `v0.1.0` highlights, limitations & `v0.2.0+` roadmap |
| **06 Implementation** | [`docs/06-implementation/implementation-plan.md`](./docs/06-implementation/implementation-plan.md) | Live milestone tracker (`M0`–`M5`), DoD & Git workflow rules |
