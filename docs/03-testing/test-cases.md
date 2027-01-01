# Test Cases & UAT Matrix — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-03-TEST-CASES` |
| **Version** | `1.1.0` |
| **Traceability** | Mapped to `FR-*` and `NFR-*` in [`../01-planning/srs.md`](../01-planning/srs.md) |

---

## 1. Authentication & Security Test Cases

| ID | Category | Scenario / Inputs | Expected Outcome | Req Ref |
| :--- | :--- | :--- | :--- | :--- |
| **TC-AUTH-01** | Integration | Unauthenticated `GET /library` and `GET /api/books` | Page redirects to `/login`; API returns `401 UNAUTHORIZED` error envelope | `FR-AUTH-01` |
| **TC-AUTH-02** | Unit/Int | Login with email `intruder@example.com` when `ALLOWED_EMAILS=owner@example.com` | Rejected with `403 FORBIDDEN`; session cleared | `FR-AUTH-02` |
| **TC-AUTH-03** | Integration | User A attempts `GET /api/books/{userB_bookId}` or `DELETE /api/highlights/{userB_id}` | RLS returns empty / `404 NOT_FOUND`; User B data unmodified | `FR-AUTH-03`, `NFR-SEC-01` |
| **TC-SEC-01** | Unit | SSRF validator called with `http://127.0.0.1/feed`, `http://169.254.169.254/latest`, `http://192.168.1.5/rss.xml`, `file:///etc/passwd` | All rejected with `SSRF_BLOCKED` error | `NFR-SEC-02` |
| **TC-SEC-02** | Unit | Client bundle audit (`next build` output inspection) | Zero occurrences of `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, or `OPENAI_API_KEY` | `NFR-SEC-03` |

---

## 2. Book Ingestion & Discovery Test Cases

| ID | Category | Scenario / Inputs | Expected Outcome | Req Ref |
| :--- | :--- | :--- | :--- | :--- |
| **TC-ING-01** | Integration | `POST /api/books/upload-url` with `.epub` (10 MB) vs `.exe` vs `.pdf` (120 MB) | `.epub` returns `200` signed URL; `.exe` returns `400 UNSUPPORTED_FORMAT`; 120 MB returns `400 FILE_TOO_LARGE` | `FR-ING-01`, `NFR-SEC-04` |
| **TC-ING-02** | Integration | `POST /api/books` after upload | Creates book row with `index_status='none'`, `index_progress=0`; triggers `0` embedding API calls | `FR-ING-01`, `NFR-COST-02` |
| **TC-ING-05** | Integration | `POST /api/books/{id}/enrich` when Google Books returns 0 items | Gracefully falls back to Open Library and returns `MetadataCandidate[]` | `FR-ING-04` |
| **TC-DISC-01** | Unit | RSS 2.0 & Atom XML parser + Hacker News mapper + feed aggregator | Extracts normalized `DiscoverFeedItem[]` (ZH & EN), deduplicates URLs, sorts newest first, and serves cached responses within 15-min TTL | `FR-DISC-01` |
| **TC-DISC-02** | Integration | `POST /api/discover/sources` with valid public RSS URL vs private LAN URL (`http://192.168.1.10/rss`) | Public valid RSS returns `201` and persists in `discover_feed_sources`; private URL rejected with `400 SSRF_BLOCKED` | `FR-DISC-02`, `NFR-SEC-02` |
| **TC-DISC-03** | Integration | `POST /api/discover/bookmarks` & `DELETE /api/discover/bookmarks/{id}` | Saves news bookmark idempotently in `discover_bookmarks` without creating any row in `books` | `FR-DISC-03` |
| **TC-DISC-04** | Integration | `GET /api/discover/digest` (cold) vs `POST /api/discover/digest` (on-demand) vs repeat `POST` (cached) | Cold `GET` triggers `0` LLM calls; on-demand `POST` generates 5–8 takeaways in active locale and caches in `discover_digests`; repeat call returns cached digest unless `force=true` | `FR-DISC-04` |
| **TC-DISC-05** | Integration | `POST /api/discover/book-picks` + `POST/PATCH/DELETE /api/wishlist` | Returns AI book recommendations enriched with Google Books/Open Library metadata; wishlist CRUD persists in `wishlist_items` separately from `books` | `FR-DISC-05` |

---

## 3. Unified Reader, PDF Tinting & Highlights Test Cases

| ID | Category | Scenario / Inputs | Expected Outcome | Req Ref |
| :--- | :--- | :--- | :--- | :--- |
| **TC-RDR-01** | Unit | `Locator` encode/decode for EPUB CFI and PDF page locators | Round-trip preserves `type`, `cfi`/`page`, `chapterTitle`, `quote`; rejects malformed JSON | `FR-RDR-01`, `FR-RDR-02` |
| **TC-RDR-02** | E2E | Switch PDF reader theme: `light` → `sepia` → `dark` → disable PDF tint | Canvas container applies exact warm paper `#F3EAD8` + `mix-blend-mode: multiply` in sepia, `invert(0.88) hue-rotate(180deg)` in dark, and removes filters when disabled | `FR-RDR-03` |
| **TC-RDR-03** | E2E | Desktop user presses `F` and toggles `Pure` / `2-Panel` / `3-Panel` | Chrome hides in Pure mode; TOC + Canvas + AI Studio align cleanly in 3-Panel mode | `FR-RDR-05` |
| **TC-RDR-04** | E2E | Mobile viewport (`390x844`): tap right 25% of reader, tap AI button | Advances 1 page; opens swipeable Bottom Sheet without horizontal overflow | `FR-RDR-06`, `NFR-UX-01` |
| **TC-NOTE-01** | Integration | `POST /api/highlights` with `color='amber'`, `tagIds=[tag1]` | Persists highlight + `highlight_tags`, generates 768-dim embedding, returns `201` | `FR-NOTE-01`, `FR-NOTE-05` |
| **TC-NOTE-02** | E2E | Click highlight card on `/notes` | Navigates to `/read/{bookId}?jump=...`, lands on exact CFI/page, applies `citation-pulse` class for 2.5s | `FR-NOTE-03` |
| **TC-NOTE-03** | Integration | `GET /api/search?q=深度工作` (Chinese query) | Matches indexed chunks and highlights containing `深度工作` and returns valid `locator` | `FR-NOTE-04` |

---

## 4. On-Demand RAG Indexing & Spoiler-Free AI Test Cases

| ID | Category | Scenario / Inputs | Expected Outcome | Req Ref |
| :--- | :--- | :--- | :--- | :--- |
| **TC-AI-01** | Unit | Client semantic chunker runs on `sample-en.epub` and `sample-zh.epub` | Produces chunks `500–800` chars with monotonically increasing `progress_pct` (`0..1`) and valid `locator` | `FR-AI-01` |
| **TC-AI-02** | Integration | `POST /api/books/{id}/index` called with 2 batches (`isFinalBatch=false`, then `true`), plus duplicate retry of batch 1 | Idempotent upsert on `(book_id, chunk_index)`, no duplicate rows, `index_status` transitions `indexing` → `ready` (`100%`) | `FR-AI-01`, `NFR-REL-01` |
| **TC-AI-03** | Unit/Int | `POST /api/ai/catch-up` & `POST /api/ai/explain` at `currentProgressPct=0.35` on book with chunks at `0.10, 0.30, 0.35, 0.36, 0.80` | `match_book_chunks` receives `p_max_progress=0.35`; zero chunks `> 0.35` appear in prompt or citations | `FR-AI-03`, `G-4` |
| **TC-AI-04** | Unit | Citation parser parses `"Key idea [cite:uuid-1] and [cite:uuid-2]."` against citation manifest | Renders 2 clickable `CitationChip` items; ignores unknown/hallucinated citation IDs safely | `FR-AI-02`, `G-3` |
| **TC-AI-05** | Integration | Scanned image PDF (`sample-scanned.pdf`) indexing attempt | Extractor detects `0` chars and displays non-destructive warning without calling `/api/books/{id}/index` | `FR-RDR-02`, `FR-AI-01` |
| **TC-AI-06** | Unit | AI provider factory with `ai_provider` = `gemini`, `openai`, `deepseek`, `openrouter` | Instantiates correct Vercel AI SDK model; returns `503 SERVICE_UNCONFIGURED` if selected provider key is missing | `FR-AI-06` |

---

## 5. Analytics & i18n Test Cases

| ID | Category | Scenario / Inputs | Expected Outcome | Req Ref |
| :--- | :--- | :--- | :--- | :--- |
| **TC-STAT-01** | Integration | Two `POST /api/reading-sessions/heartbeat` calls (`30s` + `30s`) for same book & date | Atomic upsert sums `duration_seconds` to `60` without duplicate row | `FR-STAT-01` |
| **TC-STAT-02** | Integration | `GET /api/stats` | Returns accurate `statusCounts`, `highlightCount`, and 365-day `heatmap` array | `FR-STAT-02`, `FR-STAT-03` |
| **TC-I18N-01** | E2E | Switch locale from `zh` to `en` on `/read/{bookId}` | UI strings switch to English immediately; reading locator & scroll position preserved | `FR-I18N-01` |

---

## 6. End-to-End User Acceptance Tests (`UAT-*`)

| ID | User Journey | Verification Steps | Pass Criteria |
| :--- | :--- | :--- | :--- |
| **UAT-01** | Local EPUB Upload → Read → Highlight → Cross-Device Resume | Sign in → drag-drop `sample-zh.epub` → open reader → switch to Sepia → highlight paragraph in amber with tag `#核心` → reload browser in new tab | Book resumes at exact CFI; highlight renders in amber; clicking highlight on `/notes` jumps back with pulse animation |
| **UAT-02** | Discover Tech Feed → Custom RSS & AI Daily Digest → AI Book Picks → Wishlist | Open `/discover` → filter EN/ZH tech feed → open article in new tab → bookmark item → add custom RSS in Source Manager → click "Generate Daily Digest" → switch to AI Book Picks & Wishlist tab → generate picks → add to Wishlist & search manually | News opens externally and never appears in `/library`; bookmark & custom RSS persist; AI Daily Digest caches for the day; AI picks show real covers and save cleanly into `wishlist_items` |
| **UAT-03** | PDF Reading with Paper Tinting & Mobile Bottom Sheet | Upload `sample-text.pdf` → open at mobile viewport (`390x844`) → enable Sepia & Dark PDF tint → select text → tap "Translate" in compact toolbar → inspect Bottom Sheet response | PDF blends cleanly into Sepia/Dark themes; Bottom Sheet streams translation smoothly |
| **UAT-04** | Cross-Library RAG & Reading Heatmap | Index 2 books + add 3 highlights → ask synthesis question on `/chat` → verify citations span both books/highlights → open `/stats` | Citations jump to respective books; `/stats` displays active reading minutes on today's heatmap tile |
