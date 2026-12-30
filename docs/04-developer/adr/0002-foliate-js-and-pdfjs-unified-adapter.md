# ADR-0002: Unified ReaderAdapter Using foliate-js and PDF.js with CSS Paper Tinting

- **Status:** Accepted
- **Date:** `2026-12-30`

## Context
The application must deliver an Apple Books / Readest-caliber warm-editorial reading experience for both `.epub` and `.pdf` files across desktop and mobile browsers, with synchronized reading progress, 4-color highlights, jump-back pulse animations, and unified visual themes (Light Paper, Sepia, Dark).

## Decision
1. Wrap format-specific engines behind a unified client-side **`ReaderAdapter`** interface (`src/lib/reader/adapter.ts`) and a canonical `Locator` JSON schema (`epub` CFI / `pdf` page).
2. Use **`foliate-js`** (loaded client-only via `next/dynamic(..., { ssr: false })`) as the primary EPUB rendering engine (following Readest's proven architecture).
3. Use **`pdfjs-dist` (`PDF.js`)** for text-layer PDF rendering (readable page-by-page for scanned PDFs without V1 OCR).
4. Apply non-destructive **CSS PDF paper tinting** (`mix-blend-mode: multiply` over warm paper canvas for Light/Sepia; `filter: invert(0.88) hue-rotate(180deg)` for Dark) with a per-session toggle.

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **`epub.js` (older library)** | Many legacy tutorials | Maintenance stalled, fragile CFI pagination bugs on CJK text, weaker format extensibility. |
| **Convert PDFs to HTML/Markdown on upload** | Single HTML renderer | Breaks tables, formulas, figures, and academic multi-column layouts; requires heavy server compute. |
| **React-PDF wrapper only** | Quick setup | Harder to control custom text-layer highlight overlays, tinting layers, and chunk extraction directly. |

## Consequences

### Positive
- Superior CJK/Latin typography and CFI stability for EPUB, plus natural V2 readiness for MOBI/AZW3/FB2/CBZ supported by `foliate-js`.
- PDFs visually harmonize with Warm Editorial Sepia/Dark themes without mutating source files.
- Upper UI (`ReaderShell`, `SelectionPopover`, `ReaderAiPanel`) stays completely decoupled from EPUB vs. PDF internals.

### Negative & Mitigation
- **`foliate-js` ESM/SSR Friction in Next.js:** Mitigated by strict `ssr: false` dynamic boundaries and dedicated unit/E2E smoke checks on both `sample-en.epub` and `sample-zh.epub`.
- **Smart dark-mode inversion may slightly shift vivid photos:** Mitigated by a 1-click "PDF Tint" toggle right in `ReaderToolbar`.
