import type { Highlight, Locator, ThemePrefs } from '@/types/domain';

export interface TocItem {
  id: string;
  label: string;
  href: string;
  page?: number;
  subitems?: TocItem[];
}

export interface ReaderLocationState {
  locator: Locator;
  progressPct: number;
  chapterTitle: string;
  currentPage?: number;
  totalPages?: number;
}

export interface ReaderSelectionEvent {
  text: string;
  locator: Locator;
  progressPct: number;
  chapterTitle: string;
  rect: {
    top: number;
    left: number;
    width: number;
    height: number;
  };
}

export interface ReaderAdapter {
  /** Navigate to an exact Locator (EPUB CFI or PDF page). */
  goTo: (locator: Locator) => Promise<void>;
  /** Navigate to a TOC entry href or page number. */
  goToTocItem: (item: TocItem) => Promise<void>;
  /** Advance one page/section forward. */
  next: () => Promise<void>;
  /** Move one page/section backward. */
  prev: () => Promise<void>;
  /** Play a 2.5s warm amber pulse animation on a passage / locator. */
  flashHighlight: (locator: Locator, durationMs?: number) => void;
  /** Synchronize rendered highlights onto the document surface. */
  renderHighlights: (highlights: Highlight[]) => void;
  /** Apply theme & typography preferences (Light/Sepia/Dark, font, size, line height, PDF tint). */
  applyTheme: (prefs: ThemePrefs) => void;
  /** Clear active text selection inside the reading viewport. */
  clearSelection: () => void;
}
