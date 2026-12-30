# ADR-0001: Supabase All-in-One Backend & RLS-First Isolation

- **Status:** Accepted
- **Date:** `2026-12-30`

## Context
The user wants a cloud-hosted personal web ebook knowledge base accessible across desktop, tablet, and phone browsers on free/low-cost tiers. In Phase 1, the app is strictly private (single owner), while Phase 2 may expand to a small invite-only circle (2–10 users). We need authentication, relational storage (books, highlights, tags, reading sessions), full-text search, vector similarity search (RAG), and binary ebook file storage (`~300–500` EPUBs or `50–100` PDFs).

## Decision
Use **Supabase** as the unified backend platform (`Auth` + `PostgreSQL` + `pgvector` + `Storage` 1 GB free tier) paired with **Next.js 15 on Vercel**. Every database table MUST include `user_id` and enforce PostgreSQL **Row-Level Security (RLS)** from Day 1, while Phase 1 restricts login via `ALLOWED_EMAILS` and disabled public signup.

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **Supabase + Cloudflare R2 (Day 1)** | 10 GB free object storage | Requires managing a second cloud account, S3 IAM keys, and CORS config before even hitting 1 GB. |
| **Self-hosted Docker (Postgres + MinIO)** | Full disk capacity & privacy | Requires maintaining an always-on server/NAS and remote HTTPS tunnel for mobile access. |
| **Separate Vector DB (Pinecone/Qdrant) + Postgres** | Dedicated vector scaling | Splits relational metadata (`progress_pct`, `books.index_status`, RLS) from vectors, complicating atomic deletes and spoiler-free joins. |

## Consequences

### Positive
- Single-vendor backend (`Vercel + Supabase`) minimizes configuration friction and operational overhead.
- Relational joins, FTS (`GIN`), `pgvector` HNSW search, and RLS all execute inside one transactional PostgreSQL database.
- Phase 2 small-circle invite expansion requires zero database schema refactor.

### Negative & Mitigation
- **1 GB Storage Cap on Supabase Free Tier:** Mitigated by keeping storage path abstraction clean (`src/lib/supabase/`), enabling a clean Storage Adapter migration to Cloudflare R2 (10 GB free) in V2 if needed.
- **500 MB Postgres Cap:** Mitigated by on-demand manual indexing (`ADR-0003`) so only actively selected books store 768-dim embeddings.
