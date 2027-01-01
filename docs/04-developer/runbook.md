# Developer & Operations Runbook — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-04-RUNBOOK` |
| **Version** | `1.1.0` |
| **Target Platforms** | Local Dev (Windows/macOS/Linux), Vercel, Supabase Cloud |

---

## 1. Environment Variables Reference

Create `.env.local` from `.env.example` (never commit `.env.local`):

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | — | Supabase project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | — | Supabase public anon key (safe for browser; protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | — | Server-only admin key (used only for one-off CLI/migration tasks; never used to bypass RLS in user routes) |
| `ALLOWED_EMAILS` | Yes (V1) | — | Comma-separated email allowlist for V1 private mode (e.g. `me@example.com`) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Yes (for AI) | — | Google AI Studio Gemini API key (default Chat + 768-dim Embeddings) |
| `OPENAI_API_KEY` | Optional | — | Enables OpenAI chat models in `/settings` |
| `DEEPSEEK_API_KEY` | Optional | — | Enables DeepSeek chat models in `/settings` |
| `OPENROUTER_API_KEY` | Optional | — | Enables OpenRouter chat models in `/settings` |
| `GOOGLE_BOOKS_API_KEY` | Optional | — | Raises rate limits for metadata enrichment (`POST /api/books/{id}/enrich`) |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Optional | — | Google Cloud OAuth 2.0 Web Client ID for client-side **Google Drive Picker** book upload (`drive.file` scope) |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | Optional | — | Google Cloud browser API key (restricted to Google Picker API & your origins) for **Google Drive Picker** |

---

## 2. Local Development Setup

```bash
# 1. Install dependencies
npm install

# 2. Copy env template & fill values
cp .env.example .env.local

# 3. Apply Supabase schema migrations in order (`0001_initial_schema.sql`, `0002_reading_session_heartbeat_rpc.sql`, `0003_discover_feed_and_wishlist.sql`)
# Option A: Supabase SQL Editor / Supabase MCP (`apply_migration`)
# Option B: Supabase CLI (if linked)
npx supabase db push

# 4. In Supabase Dashboard -> Authentication -> Providers -> Email:
#    - Keep Email enabled
#    - Disable "Allow new users to sign up" once your owner account is created (extra defense-in-depth alongside ALLOWED_EMAILS)

# 5. Start Next.js dev server
npm run dev
```

Open `http://localhost:3000`. Visit `http://localhost:3000/api/health` to verify which services (`supabase`, `gemini`, optional LLM providers) are configured.

---

## 3. CI/CD Pipeline Blueprint (GitHub Actions + Vercel)

Recommended `.github/workflows/ci.yml` stages on every PR and push to `main`:
1. **Lint & Typecheck:** `npm run lint && npm run typecheck`
2. **Unit & API Tests:** `npm test -- --run`
3. **Production Build Verification:** `npm run build` (with dummy `NEXT_PUBLIC_SUPABASE_URL` placeholder if secrets are absent)
4. **Secret Scan:** Verify `.env.local` is gitignored and no secret patterns exist in `src/` or `docs/`.
5. **Deploy:** Vercel auto-deploys `main` after CI passes; set environment variables in Vercel Project Settings (Production & Preview).

---

## 4. Health & Observability Diagnostics

### Application Health Check
```bash
curl -s http://localhost:3000/api/health
```
Expected: `{"ok":true,"configured":{"supabase":true,"gemini":true,"providers":["gemini"]}}`.

### Useful Supabase SQL Diagnostic Queries
```sql
-- Check per-book chunk counts and index status
SELECT id, title, format, index_status, index_progress, total_chunks,
       (SELECT count(*) FROM book_chunks bc WHERE bc.book_id = b.id) AS actual_chunks
FROM books b
ORDER BY created_at DESC;

-- Verify RLS is enabled on all public tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Check Supabase Storage usage in bytes
SELECT sum((metadata->>'size')::bigint) AS total_bytes, count(*) AS object_count
FROM storage.objects
WHERE bucket_id = 'books';
```

---

## 5. Backup, Restore & Index Reset

### Database Backup (Logical Dump)
Use Supabase Dashboard (`Database → Backups`) or `pg_dump` with your direct Postgres connection string:
```bash
pg_dump "$SUPABASE_DB_URL" --schema=public --no-owner --format=custom -f backup_ebooks_reader.dump
```

### Resetting a Stuck Book AI Index
- **Via UI:** Click "Reset Index" on the book card or call `DELETE /api/books/{bookId}/index`.
- **Via SQL:**
  ```sql
  DELETE FROM book_chunks WHERE book_id = '<BOOK_UUID>';
  UPDATE books SET index_status = 'none', index_progress = 0, total_chunks = 0 WHERE id = '<BOOK_UUID>';
  ```

---

## 6. Migration & Rollback Procedures

1. **Forward Migration:** Always add numbered SQL files under `supabase/migrations/000N_<slug>.sql` and update `docs/02-design/database-schema.md`.
2. **Application Rollback (Vercel):** Use Vercel Dashboard → Deployments → select last known good deployment → **Promote to Production** (instant rollback).
3. **Database Rollback:** Restore from pre-migration backup or execute paired down-migration SQL manually in Supabase SQL Editor.

---

## 7. Troubleshooting Guide

| Symptom | Likely Cause | Resolution |
| :--- | :--- | :--- |
| `/login` returns `403 FORBIDDEN` for owner | Email casing/whitespace mismatch or missing in `ALLOWED_EMAILS` | Verify exact email in `.env.local` / Vercel env vars; restart dev server or redeploy. |
| `foliate-js` throws `window is not defined` during `next build` | Imported in a Server Component or SSR-rendered client file | Ensure `FoliateReaderView` is loaded exclusively via `next/dynamic(..., { ssr: false })`. |
| `PDF.js` worker fails to load | Worker path misconfigured in Next.js bundler | Copy/serve `pdf.worker.min.mjs` from `/public` or configure `GlobalWorkerOptions.workerSrc` via URL import. |
| AI indexing stalls at `40%` with `429` | Gemini free-tier RPM/TPM rate limit hit | Wait 60s and click "Resume Indexing"; client queue automatically retries with exponential backoff and upserts idempotently by `(book_id, chunk_index)`. |
| Custom RSS feed returns `400 SSRF_BLOCKED` | Target URL points to localhost/LAN IP (e.g., local RSS bridge on `192.168.x.x`) | Cloud Vercel deployment blocks private/loopback IPs for SSRF protection; expose the RSS feed over a public HTTPS endpoint. |
| Chinese FTS search returns empty results | Query relies only on English stemming | Confirm `search_library_fts` uses `'simple'` config plus `ILIKE` CJK substring fallback. |
| PDF Dark mode looks inverted on photos | Smart inversion filter enabled | Click the **PDF Tint** toggle in `ReaderToolbar` to switch back to original PDF colors for that reading session. |
