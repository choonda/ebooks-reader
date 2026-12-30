# Release Notes — ebooks-reader

## `v0.1.0` (Planned V1 MVP Release)

### Release Highlights
- **Warm Editorial Reading Room:** Light Paper, Warm Sepia, and Dark Studio themes with bilingual Simplified Chinese (default) and English UI.
- **Hybrid Book Ingestion:** Local `.epub` and text-layer `.pdf` drag-and-drop upload, Project Gutenberg (Gutendex) + custom OPDS one-click import, and Google Books / Open Library metadata enrichment.
- **Unified Dual-Engine Reader (`foliate-js` + `PDF.js`):** Cross-device position sync, **PDF paper/sepia/dark tinting**, desktop **Zero-Chrome ↔ 3-Panel Studio** toggle, and mobile tap-pagination + swipeable **Bottom Sheet**.
- **Knowledge Vault:** 4-color highlights, margin notes, cross-book tags, PostgreSQL full-text search, and click-to-jump with 2.5s warm amber pulse animation.
- **On-Demand, Spoiler-Free AI Studio:** Manual per-book client-side indexing into `pgvector`, **Anara-style clickable inline citation chips**, database-enforced **spoiler-free Catch Me Up** and contextual explanations, chapter summaries, single-book & cross-library RAG chat, and multi-provider LLM switching (Gemini default + OpenAI / DeepSeek / OpenRouter).
- **Reading Analytics:** Active reading heartbeat tracking, status counts, and 365-day reading heatmap.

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
