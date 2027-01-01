# Test Plan — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-03-TEST-PLAN` |
| **Version** | `1.1.0` |
| **Status** | Approved |
| **Date** | `2027-01-01` |

---

## 1. Testing Philosophy

1. **Deterministic Core vs. Mocked External Services:** Pure domain logic (chunking, `progress_pct` calculation, `Locator` serialization, `[cite:<id>]` parsing, RSS 2.0 / Atom XML parsing, feed aggregation/filtering, SSRF IP/hostname validation, `ALLOWED_EMAILS` matching, and `zod` schemas) MUST be tested deterministically with zero network calls.
2. **External Provider Mocking:** Tests for Gemini/OpenAI/DeepSeek/OpenRouter, Hacker News, RSS feeds, Google Books, Open Library, and Supabase Auth/Storage MUST use mocked responses (`msw` or Vitest mocks) in CI so tests run offline, fast, and free.
3. **Database & RLS Verification:** Spoiler-free RPC filtering (`progress_pct <= current_progress_pct`) and RLS tenant isolation MUST be verified explicitly with two distinct mock/test user UUIDs before release.
4. **No Flaky LLM Assertions:** Never assert exact LLM prose wording; assert grounded prompt construction, exact SQL filter arguments (`maxProgress`), SSE framing (`citations`, `delta`, `done`), and `[cite:<id>]` parsing.

---

## 2. Test Pyramid & Tooling

| Layer | Share | Tools | Scope |
| :--- | :--- | :--- | :--- |
| **Static Checks** | Gate 0 | TypeScript (`tsc --noEmit`), ESLint, OpenAPI validator | Type safety, unused vars, schema validity |
| **Unit Tests** | ~65% | Vitest + Testing Library | Chunker, locator codec, SSRF guard, RSS/Atom & HN parsers, AI discover JSON parsers, citation parser, allowlist, AI provider factory |
| **API / Integration Tests** | ~25% | Vitest (Route Handler invocations + mocked Supabase/AI SDK) | All `/api/*` handlers, error envelopes, `zod` validation, SSE event streaming, RLS/spoiler SQL parameter assertions |
| **End-to-End (E2E) & Responsive Smoke** | ~10% | Playwright (Desktop `1440x900` + Mobile `390x844`) | Auth guard, upload flow, EPUB/PDF reader open, PDF tinting CSS, Zero-Chrome ↔ 3-panel toggle, highlight jump + pulse, Bottom Sheet |

---

## 3. Fixture Corpus

Keep minimal, copyright-free fixtures under `tests/fixtures/`:
- `sample-en.epub` — Tiny public-domain 3-chapter EPUB (`< 50 KB`) with cover image & TOC.
- `sample-zh.epub` — Tiny 2-chapter Simplified Chinese EPUB (`< 50 KB`) for CJK typography & chunking tests.
- `sample-text.pdf` — 5-page text-layer PDF (`< 80 KB`) for `PDF.js` extraction, selection, and tinting tests.
- `sample-scanned.pdf` — 2-page image-only PDF (`< 80 KB`) verifying graceful zero-text detection during AI indexing.
- `sample-rss.xml` — Valid RSS 2.0 / Atom XML fixture for bilingual feed parser tests.
- `mock-google-books.json` — Deterministic upstream metadata API fixture.

---

## 4. Quantitative Release Exit Criteria (`v0.1.0`)

| Criterion | Target |
| :--- | :--- |
| TypeScript & Build | `npm run typecheck` and `npm run build` exit `0` with zero errors |
| Unit & API Test Pass Rate | `100%` passing in CI (`npm test`) |
| Domain Core Line Coverage (`src/lib/*`) | `>= 80%` |
| Critical / Blocker Defects (`P0` / `S1`) | `0` open defects |
| Security Guardrails | `100%` pass on SSRF (`TC-SEC-*`), Allowlist (`TC-AUTH-*`), and Spoiler-Free (`TC-AI-03`) tests |
| Responsive Smoke Checks | Verified on both Desktop (`1440x900`) and Mobile (`390x844`) viewports |
