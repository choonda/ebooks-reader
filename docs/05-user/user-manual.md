# User Manual — ebooks-reader

## 1. Getting Started

### Prerequisites
- A modern browser (Chrome, Edge, Safari, or Firefox) on desktop, tablet, or mobile.
- An allowlisted personal email account configured in your deployment (`ALLOWED_EMAILS`).

### Signing In & Switching Language
1. Open your deployed `ebooks-reader` URL (or `http://localhost:3000` locally) and sign in on `/login`.
2. Use the **`中 / EN`** toggle in the sidebar (or `/settings`) at any time to switch between **Simplified Chinese (default)** and **English**.

---

## 2. Adding Books to Your Library

### Uploading Local EPUB/PDF or Picking from Google Drive
1. Open **Bookshelf (`/library`)**.
2. Drag and drop any DRM-free `.epub` or `.pdf` file (up to 100 MB) onto the upload dropzone, click **Choose File**, or click **Pick from Google Drive** (uses minimal per-file `drive.file` permission to download your chosen EPUB/PDF directly into your browser and upload straight to your private cloud shelf).
3. The app extracts the embedded cover and title automatically and adds the book to your shelf immediately (with `0` AI tokens spent).
4. Optional: Click the `...` menu on any book card → **Edit Metadata** → **Auto-Enrich** to pull cleaner covers and descriptions from Google Books or Open Library.

### Using the Discover Hub (`/discover` — Strictly Separate from Bookshelf)
1. **Tech & AI News Feed tab:**
   - Browse bilingual English & Chinese tech, AI, engineering, and product feeds (Hacker News, The Verge, Ars Technica, OpenAI Blog, 少数派, 阮一峰科技爱好者周刊, 36氪).
   - Click any headline to read the original article in a new tab (news never clutters your Bookshelf).
   - Use the **Bookmark** icon to save interesting articles in `/discover`'s independent Bookmarks view, or open **Manage Sources** to toggle built-in feeds and add/remove custom RSS/Atom URLs.
   - Click **Generate Daily Digest** on demand to synthesize today's bilingual headlines into 5–8 clickable takeaways in your active language (cached for the day).
2. **AI Book Picks & Wishlist tab:**
   - Pick preset topic tags or type what you feel like reading (optionally checking **Use my bookshelf tastes**) to get AI book recommendations enriched with real Google Books / Open Library covers and descriptions.
   - Click **Add to Wishlist** on any recommendation—or use the manual **Search Books** box—to manage books you want to read later (`Want` / `Acquired`) separately from your owned files.

---

## 3. Reading, Themes & Highlights

### Customizing Your Reading Space
- Click any book card to open `/read/[bookId]`.
- Click **`Aa`** in the top bar to pick **Light Paper**, **Warm Sepia**, or **Dark Studio**, adjust CJK/Latin font family (Serif / Sans), font size, and line height.
- **PDF Paper Tinting:** When reading a PDF in Sepia or Dark mode, toggle **PDF Tint** on to blend white PDF pages smoothly into warm paper or dark charcoal—or turn it off momentarily for full-color charts/photos.
- **Desktop Workspace Modes:** Press **`F`** (or tap the center of the page) to toggle **Zero-Chrome Pure Paper Mode**, or use the toolbar selector to switch between **Pure**, **2-Panel**, and **3-Panel Studio** (TOC + Reading Canvas + AI Studio).
- **Mobile & Tablet:** Tap the left/right edges to turn pages; tap the AI/Notes icon to open the swipeable **Bottom Sheet**.

### Highlighting, Notes & Cross-Book Search
1. Select any sentence in an EPUB or text-layer PDF to open the floating toolbar.
2. Pick one of 4 colors (**Amber / Sage / Sky / Rose**), add a margin note, and attach **Tags**.
3. Open **Notes & Search (`/notes`)** to filter all highlights by tag or search keywords across every indexed book and note.
4. Click any highlight or search hit to jump straight back to that exact paragraph with a warm pulse highlight.

---

## 4. Using On-Demand, Spoiler-Free AI Co-Reading

### Enabling AI on a Book (On-Demand Indexing)
1. Newly added books show **Not Indexed** so stockpiling books never wastes API quota.
2. Click **Build AI Index** on the book card or inside the reader AI panel.
3. Keep the tab open briefly while the progress badge advances to **AI Ready (`100%`)**. If interrupted, click **Resume**.

### AI Features Inside the Reader
- **Selection Explain / Translate:** Highlight any passage and click **Explain**, **Translate**, or **Explain in Book Context** (uses only content up to your current reading progress).
- **Catch Me Up (No Spoilers):** Returning to a book after a few days? Click **Catch Me Up** in the top bar—the AI summarizes key points strictly up to your current reading percentage (`progress_pct`) with zero spoilers.
- **Chapter Summary:** Click **Summarize Chapter** in the AI panel for structured takeaways.
- **Clickable Citations:** Click any `[Book · Chapter/Page]` pill inside an AI answer to jump directly to the cited passage and see it flash-highlight.

### Cross-Library AI Chat & Model Switching
- Open **Library AI Chat (`/chat`)** to synthesize insights across **all AI-ready books and all highlights**.
- Open **Settings (`/settings`)** to switch your active chat model between **Gemini (default)**, **OpenAI**, **DeepSeek**, and **OpenRouter** (provided the corresponding server API key is configured).

---

## 5. Tracking Your Reading Habit

- Open **Reading Stats (`/stats`)** to inspect your daily/weekly/monthly reading time, bookshelf status breakdown (`Want` / `Reading` / `Finished`), total highlights, and 365-day **Reading Heatmap**.

---

## 6. Frequently Asked Questions (FAQ)

- **Why didn't AI indexing work on one of my PDFs?**
  V1 supports standard text-layer PDFs. If a PDF consists purely of scanned page images with zero embedded text, you can still read it page-by-page, but text highlighting and AI indexing are not available until V2 OCR is added.
- **Will switching my chat model to DeepSeek or OpenAI break my indexed books?**
  No. Chat/summary models switch independently while vector embeddings stay locked to 768-dim Gemini vectors, so you never need to re-index your library.
- **Does reading time keep counting if I leave a tab open overnight?**
  No. Heartbeats pause automatically whenever the browser tab is hidden or inactive for more than 60 seconds.
