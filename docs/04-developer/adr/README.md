# Architecture Decision Records (ADR) — ebooks-reader

This directory records the major architectural decisions made for **ebooks-reader**.

## Governance Rule (Immutability)

- Once an ADR reaches **`Accepted`** status, its historical content MUST NOT be overwritten.
- If a future milestone reverses or changes a decision, create a new sequentially numbered ADR (`0006-*.md`) and update the old ADR's status to **`Superseded by ADR-0006`**.

## ADR Index

| ID | Decision Title | Status | Date |
| :--- | :--- | :--- | :--- |
| [`ADR-0001`](./0001-supabase-all-in-one-and-rls-first.md) | Supabase All-in-One Backend (`Auth` + `PostgreSQL`/`pgvector` + `Storage`) & RLS-First Isolation | Accepted | `2026-12-30` |
| [`ADR-0002`](./0002-foliate-js-and-pdfjs-unified-adapter.md) | Unified `ReaderAdapter` Using `foliate-js` (EPUB) and `PDF.js` (PDF) with CSS Paper Tinting | Accepted | `2026-12-30` |
| [`ADR-0003`](./0003-client-side-on-demand-rag-indexing.md) | Manual On-Demand Client-Side Chunking & Rate-Limited Batch `pgvector` Indexing | Accepted | `2026-12-30` |
| [`ADR-0004`](./0004-database-level-spoiler-free-rag.md) | Database-Level Spoiler-Free RAG Enforcement via `progress_pct` Filtering | Accepted | `2026-12-30` |
| [`ADR-0005`](./0005-vercel-ai-sdk-multi-provider-gemini-default.md) | Vercel AI SDK Multi-Provider Chat Layer with Locked 768-Dim Gemini Embeddings | Accepted | `2026-12-30` |
