# UI/UX Wireframes & Warm Editorial Design System — ebooks-reader

## Document Metadata

| Field | Value |
| :--- | :--- |
| **Document ID** | `DOC-02-UIUX` |
| **Version** | `1.1.0` |
| **Aesthetic** | Warm Editorial Reading Room (Apple Books + Readwise Reader + NotebookLM) |
| **Languages** | Simplified Chinese (`zh`, default) / English (`en`) |

---

## 1. Information Architecture & Navigation Flow

```mermaid
flowchart LR
    Login["/login (Allowlist Auth)"] --> Library["/library (Bookshelf & Upload)"]
    Library --> Reader["/read/:bookId (Immersive Reader Studio)"]
    Library --> Discover["/discover (Tech Feed + AI Book Picks & Wishlist)"]
    Library --> Notes["/notes (Highlights, Tags & FTS Search)"]
    Library --> GlobalChat["/chat (Cross-Library RAG Studio)"]
    Library --> Stats["/stats (Reading Analytics & Heatmap)"]
    Library --> Settings["/settings (Locale, Theme & AI Models)"]
    Notes -- "Click highlight jump" --> Reader
    GlobalChat -- "Click citation chip" --> Reader
    Discover -- "External link (new tab)" --> ExternalWeb["Original Tech News & Blogs"]
    Discover -- "Acquired -> upload local file" --> Library
```

---

## 2. Primary Screen Wireframes

### 2.1 Bookshelf (`/library` — Desktop)
```text
+--------------------+--------------------------------------------------------------------+
|  ebooks-reader     |  [Search books...]   [Status: All v] [Format: All v]  [+ Upload]   |
|                    |--------------------------------------------------------------------|
|  > Bookshelf       |  Continue Reading                                                  |
|    Discover        |  +-------------------------------+ +-----------------------------+ |
|    Notes & Search  |  | [Cov] Deep Work      [AI Ready]| | [Cov] 置身事内   [Index 45%] | |
|    Library AI Chat |  |       Cal Newport    64% =====>| |       兰小欢     22% ==>     | |
|    Reading Stats   |  +-------------------------------+ +-----------------------------+ |
|    Settings        |                                                                    |
|                    |  All Books (14)                                                    |
|  [中 / EN]         |  +----------+  +----------+  +----------+  +----------+            |
|  [Light|Sepia|Dark]|  |  Cover   |  |  Cover   |  |  Cover   |  |  Cover   |            |
|                    |  |  Title   |  |  Title   |  |  Title   |  |  Title   |            |
|                    |  | [EPUB]   |  | [PDF]    |  | [EPUB]   |  | [PDF]    |            |
|                    |  | [Index+] |  | [AI ✓]   |  | [Index+] |  | [AI ✓]   |            |
+--------------------+--+----------+--+----------+--+----------+--+----------+------------+
```

### 2.2 Immersive Reader — 3-Panel Studio vs. Zero-Chrome (`/read/[bookId]`)
```text
+-----------------------------------------------------------------------------------------+
| <- Library | Deep Work · Ch.3 (42%) | [Aa Theme] [PDF Tint] [Pure|2P|3P] [Catch Me Up] |
+-------------------+-----------------------------------------+---------------------------+
| [TOC|Notes|Tags]  |                                         | [AI Chat | Summary]       |
|                   |        Chapter 3: Quit Social Media     |                           |
| Ch.1 Deep Work    |                                         | > What are the author's   |
| Ch.2 Embrace...   |  Most knowledge workers default to the  |   core rules so far?      |
| > Ch.3 Quit...    |  any-benefit approach to network tool   |                           |
| Ch.4 Drain the... |  selection. ==[Warm Amber Highlight]==  | Based on chapters you     |
|                   |  +-----------------------------------+  | have read, there are 2    |
| --- Highlights -- |  | [●][●][●][●] | Note | Explain | Tr|  | principles [Deep Work·C1] |
| [●] "The ability  |  +-----------------------------------+  | and [Deep Work·C2].       |
|     to perform.." |                                         |  ^ Click -> jump + flash! |
|     #focus        |  (Click center or press F for Pure      |                           |
|                   |   Zero-Chrome Paper Mode)               | [Spoiler-Free: ON (42%)]  |
|                   |                                         | [Ask about this book... ] |
+-------------------+-----------------------------------------+---------------------------+
```

### 2.3 Mobile / Tablet Reader (`< 1024px`)
```text
+-----------------------------------+
| <-  Deep Work (42%)   [Aa] [AI ✨] |
+-----------------------------------+
| < Tap  |                          |
|  Prev  |  Chapter 3: Quit Social  |
|  Page  |  Media                   |
|        |                          |
|        |  Most knowledge workers  |
|        |  default to the ==any-   |
|        |  benefit approach==...   |
|        |  [● ● ● ● | Note | AI]   |
|        |                          |
|        |             Tap Next >   |
+========|==== Bottom Sheet ========+
|  === (drag handle)                |
|  [AI Studio] [Notes] [TOC]        |
|  [Catch Me Up (No Spoilers)]      |
|  [Ask about this book...    Send] |
+-----------------------------------+
```

### 2.4 Reading Analytics (`/stats`)
```text
+-------------------------------------------------------------------------+
| Reading Analytics                                                       |
| +---------------+ +---------------+ +---------------+ +---------------+ |
| | Today: 42m    | | This Week: 5h | | Finished: 12  | | Highlights:89 | |
| +---------------+ +---------------+ +---------------+ +---------------+ |
|                                                                         |
| 365-Day Reading Heatmap                                                 |
| [ ][.][o][O][#][.][o][O][.][ ][o][#][O][.][o][ ][.][o][O][#]...         |
| Less [ ] [.] [o] [O] [#] More                                           |
|                                                                         |
| Bookshelf Breakdown:  Want (8)  |  Reading (3)  |  Finished (12)        |
+-------------------------------------------------------------------------+
```

### 2.5 Discover Hub (`/discover` — 2 Tabs, Strictly Separate from Bookshelf)
```text
+-------------------------------------------------------------------------+
| Discover Hub (探索发现)                                                  |
| [ Tech & AI Feed (科技资讯) ]   [ AI Book Picks & Wishlist (推书与想读) ] |
+-------------------------------------------------------------------------+
| TAB 1: Tech & AI Feed                                                   |
| +---------------------------------------------------------------------+ |
| | ✨ AI Daily Digest (今日速览)         [ Generate / Regenerate ]      | |
| | • 5–8 concise takeaways in active UI locale with clickable sources  | |
| +---------------------------------------------------------------------+ |
| [All | 中文 | EN] [Source v] [Search...] [All | ★ Bookmarks] [Sources]  |
| +-------------------------------+ +-----------------------------------+ |
| | Hacker News · EN · 2h ago [★] | | 少数派 · ZH · 3h ago           [☆] | |
| | Headline opens in new tab ↗   | | Headline opens in new tab ↗       | |
| | Short excerpt... [Discuss ↗]  | | Short excerpt...                  | |
| +-------------------------------+ +-----------------------------------+ |
+-------------------------------------------------------------------------+
| TAB 2: AI Book Picks & Wishlist (Top / Bottom Split)                    |
| --- Top: AI Book Picks (AI 智能推书) ----------------------------------- |
| [AI & Tech] [Engineering] [Product] [Sci-Fi] [Psychology] [History]     |
| [Ask AI what you feel like reading...]  [✓ Use my bookshelf] [Recommend]|
| +-------------------------------+ +-----------------------------------+ |
| | [Cover] Book Title            | | [Cover] Book Title                | |
| | Author · AI Pitch · [+ Want]  | | Author · AI Pitch · [✓ In List]   | |
| +-------------------------------+ +-----------------------------------+ |
| --- Bottom: Wishlist (想读清单) ---------------------------------------- |
| [All | Want | Acquired]         [+ Search Google Books / Open Library]  |
| [Cover] Book Title · Author · Reason · [Mark Acquired] [Upload] [Del]   |
+-------------------------------------------------------------------------+
```

---

## 3. Warm Editorial Design Tokens

### 3.1 Theme Surface & Ink Tokens

| Token | Light Paper (`light`) | Warm Sepia (`sepia`) | Dark Studio (`dark`) |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FBF9F5` | `#F3EAD8` | `#1B1A18` |
| `--bg-surface` | `#F4EFE6` | `#EAE0C8` | `#24221F` |
| `--bg-elevated` | `#FFFFFF` | `#F8F2E4` | `#2C2925` |
| `--border-subtle` | `#E6DEC8` | `#D8C9A8` | `#34302B` |
| `--ink-primary` | `#24211D` | `#3B3126` | `#E7E2D8` |
| `--ink-secondary` | `#6B635B` | `#6E5D4B` | `#A49B8E` |
| `--accent-primary` | `#B4532A` (Terracotta) | `#9E4722` | `#D98A4E` (Warm Amber) |

### 3.2 Highlight Swatch Tokens & Pulse Animation

| Highlight Color | Light / Sepia Fill | Dark Mode Fill | Border / Swatch |
| :--- | :--- | :--- | :--- |
| `amber` | `rgba(245, 158, 11, 0.28)` | `rgba(245, 158, 11, 0.24)` | `#D97706` |
| `sage` | `rgba(101, 163, 13, 0.22)` | `rgba(132, 204, 22, 0.22)` | `#65A30D` |
| `sky` | `rgba(14, 165, 233, 0.22)` | `rgba(56, 189, 248, 0.22)` | `#0284C7` |
| `rose` | `rgba(244, 63, 94, 0.20)` | `rgba(251, 113, 133, 0.22)` | `#E11D48` |

- **Jump-Back Pulse Animation (`@keyframes citation-pulse`):** 2.5 seconds (`2` pulses) transitioning background from `rgba(217, 138, 78, 0.55)` with `0 0 0 4px rgba(217, 138, 78, 0.25)` back to resting highlight state.

### 3.3 Status & AI Index Badges

| Badge State | Label (`zh` / `en`) | Color Token |
| :--- | :--- | :--- |
| `index_status = 'none'` | 未索引 / Not Indexed | Neutral stone (`#6B635B` on `#EFECE6`) |
| `index_status = 'indexing'` | 索引中 45% / Indexing 45% | Warm amber pulsing dot |
| `index_status = 'ready'` | AI 已就绪 / AI Ready | Sage green (`#3F6212` on `#ECFCCB`) |
| `index_status = 'failed'` | 索引失败 / Failed | Terracotta red (`#991B1B` on `#FEE2E2`) |

### 3.4 PDF Paper Tinting CSS Rules
- **Sepia Mode (`pdfTintEnabled = true`):** Canvas container background `#F3EAD8`, canvas element uses `mix-blend-mode: multiply; filter: contrast(0.96);`.
- **Dark Mode (`pdfTintEnabled = true`):** Canvas container background `#1B1A18`, canvas element uses `filter: invert(0.88) hue-rotate(180deg) contrast(0.95);`.
- **Light Paper Mode (`pdfTintEnabled = true`):** Canvas container background `#FBF9F5`, canvas uses `mix-blend-mode: multiply;` to softly warm harsh `#FFFFFF` PDF backgrounds.

### 3.5 Typography Scale
- **UI Font Stack:** `Inter`, `"Noto Sans SC"`, `system-ui`, `sans-serif`.
- **Reader Serif Stack (Default):** `Newsreader`, `Georgia`, `"Noto Serif SC"`, `"Songti SC"`, `serif`.
- **Reader Sans Stack:** `Inter`, `"Noto Sans SC"`, `sans-serif`.
- **Optimal Reading Measure:** `62ch`–`72ch` centered column on desktop; comfortable `18px` default size and `1.75` line height for mixed Chinese/English prose.
