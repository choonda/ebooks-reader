# Release Notes — ebooks-reader

## `v0.2.0` (Planned — Milestone 6: Discover Hub Overhaul)

### Planned Highlights
- **Discover Hub Replaces Legacy Public-Domain Catalog:** Removes Gutendex and OPDS importers in favor of a dedicated two-tab `/discover` workspace kept strictly separate from the Bookshelf.
- **Bilingual Tech & AI News Feed:** Built-in English/Chinese sources (Hacker News, The Verge, Ars Technica, OpenAI Blog, 少数派, 阮一峰科技爱好者周刊, 36氪), SSRF-guarded custom RSS/Atom subscription manager, 15-minute server-side caching, direct external-link reading, independent news bookmarks, and an on-demand cached **AI Daily Digest**.
- **AI Book Picks & Independent Wishlist:** Topic-tag + free-text AI book recommendations (optionally grounded in bookshelf tastes) verified via Google Books / Open Library, paired with a standalone `wishlist_items` tracker supporting both AI picks and manual book search.

---

## `v0.1.0` — Initial V1 MVP Release (`2027-01-01`)

### Release Highlights
- **Warm Editorial Reading Room:** Light Paper, Warm Sepia, and Dark Studio themes with bilingual Simplified Chinese (default) and English UI.
- **Hybrid Book Ingestion:** Local `.epub` and text-layer `.pdf` drag-and-drop upload, Project Gutenberg (Gutendex) + custom OPDS one-click import, and Google Books / Open Library metadata enrichment.
- **Unified Dual-Engine Reader (`foliate-js` + `PDF.js`):** Cross-device position sync, **PDF paper/sepia/dark tinting**, desktop **Zero-Chrome ↔ 3-Panel Studio** toggle (`F` shortcut), and mobile tap-pagination + swipeable **Bottom Sheet**.
- **Knowledge Vault:** 4-color highlights, margin notes, cross-book tags, PostgreSQL full-text search, and click-to-jump with 2.5s warm amber pulse animation.
- **On-Demand, Spoiler-Free AI Studio:** Manual per-book client-side indexing into `pgvector`, **Anara-style clickable inline citation chips**, database-enforced **spoiler-free Catch Me Up** and contextual explanations, chapter summaries, single-book & cross-library RAG chat, and multi-provider LLM switching (Gemini default + OpenAI / DeepSeek / OpenRouter).
- **Reading Analytics:** Visibility/idle-aware active reading heartbeat tracking, status breakdown, and interactive 365-day reading heatmap.

### Verification Summary (`v0.1.0`)
- **Static Gates:** `npm run typecheck` and `npm run lint` pass with zero errors.
- **Automated Tests & Coverage:** 21 Vitest test suites (57 tests) passing with `> 82%` line coverage across `src/lib/*`, covering SSRF (`TC-SEC-01`), client secret hygiene (`TC-SEC-02`), allowlist auth (`TC-AUTH-01`/`02`), ingestion (`TC-ING-01`–`05`), locator/notes/FTS (`TC-RDR-01`, `TC-NOTE-01`/`03`), spoiler-free RAG & multi-provider AI (`TC-AI-01`–`06`), and reading analytics (`TC-STAT-01`/`02`).
- **E2E Responsive Smoke:** Playwright suite verified on Desktop (`1440x900`) and Mobile (`390x844`) with zero horizontal overflow and zero uncaught page errors.

### Known Limitations in `v0.1.0`
- **DRM-Free Files Only:** Encrypted Kindle/Adobe DRM books cannot be opened.
- **Scanned PDFs (No V1 OCR):** Image-only scanned PDFs can be read page-by-page but cannot be text-highlighted or indexed for RAG.
- **Browser Tab Open During Indexing:** On-demand indexing runs client-side to stay within Vercel free-tier timeouts; closing the tab pauses indexing until manually resumed.
- **Supabase Free Storage Cap (1 GB):** Holds roughly 300–500 EPUBs or 50–100 PDFs before requiring storage expansion.

### Roadmap (`v0.2.0+`)
- One-click **Markdown / Obsidian / Notion** highlight & AI summary export.
- **Small-Circle Invite Mode:** Invite codes, per-user AI usage quotas, and encrypted per-user BYOK API keys (building directly on V1's RLS schema).
- **Cloudflare R2 Storage Adapter** (10 GB free) for larger PDF collections.
- **On-Demand Page OCR** via multimodal vision LLM for scanned PDF pages.
- **MOBI / AZW3 / CBZ** format support via `foliate-js`, spaced-repetition flashcards, and audio overview experiments.
