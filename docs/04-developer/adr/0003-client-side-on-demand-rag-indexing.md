# ADR-0003: Manual On-Demand Client-Side Chunking & Rate-Limited Batch Indexing

- **Status:** Accepted
- **Date:** `2026-12-30`

## Context
Vercel Hobby Serverless Functions enforce strict execution timeouts (`~10s`) and request payload limits (`4.5 MB`), while free-tier Gemini Embedding APIs enforce per-minute rate limits (RPM/TPM). Additionally, personal readers often bulk-upload dozens of books they will not read immediately and want to avoid wasting embedding quota or database storage on unread books.

## Decision
1. **Manual On-Demand Trigger:** Uploading or importing a book sets `index_status = 'none'` and executes **zero** embedding calls. Users explicitly click **"Build AI Index"** on a book card or in the reader when they want RAG enabled for that book.
2. **Client-Side Extraction & Chunking:** The user's browser parses the EPUB/PDF via `foliate-js`/`PDF.js`, extracts chapters/pages, splits text into 500–800 char semantic chunks with `progress_pct` and `locator`, and detects scanned image PDFs (0 extracted characters) before spending any API tokens.
3. **Rate-Limited Idempotent Batch Upsert:** The browser sends `<= 20` chunks per `POST /api/books/{bookId}/index` call, persists `index_progress`, backs off exponentially on HTTP `429`, and uses `UNIQUE (book_id, chunk_index)` for safe resume/retry.

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **Auto-index every book on upload inside Next.js API** | Zero-click convenience | Hits Vercel 10s timeout on large PDFs, wastes quota on unread books, triggers 429 on bulk uploads. |
| **External Background Worker (Inngest / Trigger.dev / Python server)** | Handles huge files async | Adds extra infrastructure, accounts, and deployment complexity unnecessary for a personal app. |

## Consequences

### Positive
- Uploads finish instantaneously; zero API quota is spent on stockpiled unread books.
- Zero risk of Vercel Serverless timeouts or OOM crashes from heavy PDF parsing.
- Live progress bar (`0% → 100%`) and resumable retries give transparent user feedback.

### Negative & Mitigation
- **Browser tab must remain open while indexing a book:** Mitigated by keeping chunking fast in-browser and saving progress per 20-chunk batch so reopening and clicking "Resume" continues cleanly from remaining batches.
