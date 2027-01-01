# Bug Report Template — ebooks-reader

> **SECURITY WARNING — SCRUB SECRETS BEFORE SUBMITTING:**
> Never paste `.env.local` contents, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`, or browser session cookies (`sb-*`) into bug reports, screenshots, or logs.

---

## Summary
<!-- Concise one-line description of the defect -->

## Metadata
- **Bug ID / Issue #:** `BUG-XXXX`
- **Severity:**
  - [ ] `S1 - Critical` (Data loss, RLS/auth bypass, spoiler leakage, app crash)
  - [ ] `S2 - High` (Core reader/indexing/AI flow broken with no workaround)
  - [ ] `S3 - Medium` (Feature degraded, workaround exists)
  - [ ] `S4 - Low` (Visual polish, typo, minor spacing issue)
- **Component:**
  - [ ] Auth / Middleware / RLS
  - [ ] Bookshelf / Upload / Discover Hub (Tech Feed, Custom RSS, AI Book Picks & Wishlist)
  - [ ] Reader — EPUB (`foliate-js`)
  - [ ] Reader — PDF (`PDF.js` / PDF Tinting)
  - [ ] Highlights / Tags / Full-Text Search
  - [ ] On-Demand Indexing / `pgvector`
  - [ ] AI Studio (Chat / Explain / Summarize / Catch Me Up / Citations)
  - [ ] Reading Stats / Heatmap
  - [ ] i18n (`zh` / `en`) / Mobile Responsive UI

## Environment Details
- **App Version / Git Commit:**
- **Environment:** Local Dev / Vercel Preview / Vercel Production
- **Device & Viewport:** (e.g., Desktop 1440x900 / iPhone Safari 390x844 / iPad)
- **Browser & Version:**
- **Active Theme & Locale:** (`light` / `sepia` / `dark`, `zh` / `en`)
- **Active AI Provider & Model:** (if AI-related)
- **Book Format & Size:** (if reader/indexing-related, e.g., EPUB 4.2 MB / PDF 18 MB)

## Steps to Reproduce
1. Navigate to `...`
2. Perform action `...`
3. Observe `...`

## Expected Behavior
<!-- Reference FR-*, NFR-*, or TC-* ID if applicable -->

## Actual Behavior
<!-- What happened instead? Include exact error code from Error Envelope if applicable -->

## Evidence (Scrubbed)
- **Browser Console / Network Error (redact tokens/cookies):**
  ```text
  Paste scrubbed error log here
  ```
- **Screenshot / Screen Recording:** *(attach scrubbed image)*
- **Related Requirement / Test Case ID:** (e.g., `FR-AI-03`, `TC-AI-03`)
