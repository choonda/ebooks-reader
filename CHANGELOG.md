# Changelog

All notable changes to **ebooks-reader** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Complete AI-ready SDLC documentation suite under `docs/` (`01-planning` through `06-implementation`), OpenAPI 3.1.0 specification, ERD & data dictionary, 5 Architecture Decision Records (ADRs), QA test matrix, developer runbook, and live milestone tracker.

## [0.1.0] - Planned (V1 MVP)

### Planned Features
- **Foundation & Auth (M0):** Next.js 15 App Router scaffold, Warm Editorial theme tokens (Light Paper / Sepia / Dark), `next-intl` Simplified Chinese (default) & English localization, Supabase Auth email-allowlist login, and RLS-enabled PostgreSQL + `pgvector` schema.
- **Hybrid Ingestion (M1):** Drag-and-drop local `.epub` and text-layer `.pdf` upload to Supabase Storage, Gutendex (Project Gutenberg) and custom OPDS catalog browser with one-click import, and Google Books / Open Library metadata enrichment.
- **Unified Dual-Engine Reader & Notes (M2):** `ReaderAdapter` powered by `foliate-js` (EPUB) and `PDF.js` (PDF), PDF paper/sepia/dark tinting, Zero-Chrome ↔ 2-Panel ↔ 3-Panel layout switching, mobile tap-pagination & Bottom Sheet, 4-color highlights/notes, tags, cross-book FTS search, and jump-to-passage pulse highlight.
- **On-Demand Spoiler-Free AI Co-Reading (M3):** Client-side text extraction and rate-limited batch `pgvector` indexing, Anara-style clickable inline citation chips, database-level spoiler-free "Catch Me Up" recaps and contextual explanations (`progress_pct <= current_progress_pct`), chapter summaries, single-book and cross-book RAG chat, and Vercel AI SDK multi-provider switching (Gemini default + OpenAI / DeepSeek / OpenRouter).
- **Analytics & Polish (M4–M5):** Active reading heartbeat tracking, yearly reading heatmap, bookshelf status analytics, responsive QA pass, and Vercel + Supabase deployment readiness.
