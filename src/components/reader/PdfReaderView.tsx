'use client';

import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type {
  ReaderAdapter,
  ReaderLocationState,
  ReaderSelectionEvent,
  TocItem,
} from '@/lib/reader/adapter';
import { cn } from '@/lib/utils';
import type { Highlight, HighlightColor, Locator, ThemePrefs } from '@/types/domain';

interface PdfReaderViewProps {
  downloadUrl: string;
  initialLocator: Locator | null;
  themePrefs: ThemePrefs;
  highlights: Highlight[];
  onAdapterReady: (adapter: ReaderAdapter) => void;
  onTocReady: (toc: TocItem[]) => void;
  onRelocate: (state: ReaderLocationState) => void;
  onSelection: (selection: ReaderSelectionEvent | null) => void;
  onError: (message: string) => void;
}

interface PdfPageHandle {
  getViewport: (opts: { scale: number }) => {
    width: number;
    height: number;
    transform: number[];
  };
  render: (params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number; transform: number[] };
  }) => { promise: Promise<void>; cancel?: () => void };
  getTextContent: () => Promise<{
    items: Array<{
      str?: string;
      transform?: number[];
      width?: number;
      height?: number;
    }>;
  }>;
}

interface PdfDocumentHandle {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageHandle>;
  getOutline: () => Promise<
    Array<{
      title?: string;
      dest?: string | unknown[] | null;
      items?: unknown[];
    }> | null
  >;
  getDestination: (id: string) => Promise<unknown[] | null>;
  getPageIndex: (ref: unknown) => Promise<number>;
  destroy: () => Promise<void>;
}

interface RenderedTextSpan {
  id: number;
  str: string;
  left: number;
  top: number;
  fontSize: number;
  width: number;
  highlightColor?: HighlightColor;
  isPulsing?: boolean;
}

export default function PdfReaderView({
  downloadUrl,
  initialLocator,
  themePrefs,
  highlights,
  onAdapterReady,
  onTocReady,
  onRelocate,
  onSelection,
  onError,
}: PdfReaderViewProps) {
  const t = useTranslations('reader');

  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = React.useRef<HTMLDivElement | null>(null);
  const pdfDocRef = React.useRef<PdfDocumentHandle | null>(null);

  const [totalPages, setTotalPages] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState<number>(() =>
    initialLocator?.type === 'pdf' && initialLocator.page ? initialLocator.page : 1
  );
  const [pageSize, setPageSize] = React.useState<{ width: number; height: number }>({
    width: 680,
    height: 920,
  });
  const [containerWidth, setContainerWidth] = React.useState(760);
  const [textSpans, setTextSpans] = React.useState<RenderedTextSpan[]>([]);
  const [isScannedPage, setIsScannedPage] = React.useState(false);
  const [pulsingQuote, setPulsingQuote] = React.useState<string | null>(null);
  const [pagePulseActive, setPagePulseActive] = React.useState(false);

  const currentPageRef = React.useRef(currentPage);
  const totalPagesRef = React.useRef(totalPages);
  const pulseTimerRef = React.useRef<number | null>(null);

  currentPageRef.current = currentPage;
  totalPagesRef.current = totalPages;

  // Observe available width for responsive PDF scaling
  React.useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        const nextWidth = Math.max(300, Math.min(860, entry.contentRect.width - 32));
        setContainerWidth(nextWidth);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load PDF document via pdfjs-dist
  React.useEffect(() => {
    let cancelled = false;

    const loadDocument = async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadingTask = pdfjsLib.getDocument({
          url: downloadUrl,
          withCredentials: false,
        });
        const doc = (await loadingTask.promise) as unknown as PdfDocumentHandle;
        if (cancelled) {
          void doc.destroy();
          return;
        }

        pdfDocRef.current = doc;
        setTotalPages(doc.numPages);
        totalPagesRef.current = doc.numPages;

        const startPage = Math.min(
          doc.numPages,
          Math.max(
            1,
            initialLocator?.type === 'pdf' && initialLocator.page
              ? initialLocator.page
              : 1
          )
        );
        setCurrentPage(startPage);

        // Extract PDF outline into unified TocItem[]
        try {
          const outline = await doc.getOutline();
          if (outline && outline.length > 0) {
            const tocItems: TocItem[] = [];
            for (let i = 0; i < outline.length; i++) {
              const entry = outline[i];
              let pageNumber: number | undefined;
              try {
                let dest = entry.dest;
                if (typeof dest === 'string') {
                  dest = await doc.getDestination(dest);
                }
                if (Array.isArray(dest) && dest[0]) {
                  const idx = await doc.getPageIndex(dest[0]);
                  pageNumber = idx + 1;
                }
              } catch {
                // Skip unresolvable outline destination
              }
              if (entry.title && pageNumber) {
                tocItems.push({
                  id: `pdf-toc-${i}`,
                  label: entry.title.trim(),
                  href: `#page=${pageNumber}`,
                  page: pageNumber,
                });
              }
            }
            onTocReady(tocItems);
          } else {
            onTocReady([]);
          }
        } catch {
          onTocReady([]);
        }

        const adapter: ReaderAdapter = {
          goTo: async (locator: Locator) => {
            if (locator.type === 'pdf' && locator.page) {
              const clamped = Math.min(
                totalPagesRef.current || 1,
                Math.max(1, locator.page)
              );
              setCurrentPage(clamped);
            }
          },
          goToTocItem: async (item: TocItem) => {
            if (item.page) {
              const clamped = Math.min(
                totalPagesRef.current || 1,
                Math.max(1, item.page)
              );
              setCurrentPage(clamped);
            }
          },
          next: async () => {
            setCurrentPage((prev) =>
              Math.min(totalPagesRef.current || prev, prev + 1)
            );
          },
          prev: async () => {
            setCurrentPage((prev) => Math.max(1, prev - 1));
          },
          flashHighlight: (locator: Locator, durationMs = 2500) => {
            if (pulseTimerRef.current) {
              window.clearTimeout(pulseTimerRef.current);
            }
            setPulsingQuote(locator.quote?.trim() || null);
            setPagePulseActive(true);
            pulseTimerRef.current = window.setTimeout(() => {
              setPulsingQuote(null);
              setPagePulseActive(false);
            }, durationMs);
          },
          renderHighlights: () => {
            // Driven declaratively via React highlights prop
          },
          applyTheme: () => {
            // Driven declaratively via React themePrefs prop
          },
          clearSelection: () => {
            window.getSelection()?.removeAllRanges();
          },
        };

        onAdapterReady(adapter);
      } catch (err) {
        if (!cancelled) {
          onError(
            err instanceof Error ? err.message : 'Unable to render PDF document.'
          );
        }
      }
    };

    void loadDocument();

    return () => {
      cancelled = true;
      if (pulseTimerRef.current) {
        window.clearTimeout(pulseTimerRef.current);
      }
      if (pdfDocRef.current) {
        void pdfDocRef.current.destroy();
        pdfDocRef.current = null;
      }
    };
    // Intentionally load document once per downloadUrl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloadUrl]);

  // Render active PDF page onto canvas + positioned selectable text layer
  React.useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || totalPages === 0) return;

    let cancelled = false;
    let activeRenderTask: { promise: Promise<void>; cancel?: () => void } | null = null;

    const renderPage = async () => {
      try {
        const page = await doc.getPage(currentPage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = containerWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        setPageSize({ width: viewport.width, height: viewport.height });

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        activeRenderTask = page.render({ canvasContext: ctx, viewport });
        await activeRenderTask.promise;
        if (cancelled) return;

        // Extract selectable text layer coordinates
        const textContent = await page.getTextContent();
        if (cancelled) return;

        const spans: RenderedTextSpan[] = [];
        let nonEmptyChars = 0;

        for (let i = 0; i < textContent.items.length; i++) {
          const item = textContent.items[i];
          const str = item.str ?? '';
          if (!str) continue;
          nonEmptyChars += str.trim().length;

          const tx = item.transform ?? [1, 0, 0, 1, 0, 0];
          const fontSize = Math.max(8, Math.hypot(tx[2], tx[3]) * scale);
          const left = tx[4] * scale;
          const top = viewport.height - tx[5] * scale - fontSize * 0.85;
          const width = (item.width ?? str.length * 6) * scale;

          spans.push({
            id: i,
            str,
            left,
            top,
            fontSize,
            width,
          });
        }

        setTextSpans(spans);
        setIsScannedPage(nonEmptyChars === 0);

        const progressPct = totalPages > 1 ? (currentPage - 1) / (totalPages - 1) : 1;
        const chapterTitle = `Page ${currentPage} / ${totalPages}`;
        onRelocate({
          locator: {
            type: 'pdf',
            cfi: null,
            page: currentPage,
            chapterTitle,
          },
          progressPct,
          chapterTitle,
          currentPage,
          totalPages,
        });
      } catch {
        // Ignore cancelled render task errors on quick page flips
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      try {
        activeRenderTask?.cancel?.();
      } catch {
        // Ignore cancel failures
      }
    };
  }, [currentPage, totalPages, containerWidth, onRelocate]);

  // Match page highlights & active pulse quote onto rendered text spans
  const pageHighlights = React.useMemo(
    () =>
      highlights.filter(
        (h) => h.locator.type === 'pdf' && h.locator.page === currentPage
      ),
    [highlights, currentPage]
  );

  const decoratedSpans = React.useMemo(() => {
    return textSpans.map((span) => {
      const cleaned = span.str.trim().toLowerCase();
      if (cleaned.length < 2) return span;

      let highlightColor: HighlightColor | undefined;
      for (const hl of pageHighlights) {
        const q = hl.quoteText.toLowerCase();
        if (q.includes(cleaned) || cleaned.includes(q.slice(0, 24))) {
          highlightColor = hl.color;
          break;
        }
      }

      const isPulsing =
        Boolean(pulsingQuote) &&
        (pulsingQuote!.toLowerCase().includes(cleaned) ||
          cleaned.includes(pulsingQuote!.toLowerCase().slice(0, 24)));

      return { ...span, highlightColor, isPulsing };
    });
  }, [textSpans, pageHighlights, pulsingQuote]);

  const handleTextMouseUp = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      onSelection(null);
      return;
    }

    const text = sel.toString().trim();
    if (!text) {
      onSelection(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const progressPct = totalPages > 1 ? (currentPage - 1) / (totalPages - 1) : 1;
    const chapterTitle = `Page ${currentPage} / ${totalPages}`;

    onSelection({
      text,
      locator: {
        type: 'pdf',
        cfi: null,
        page: currentPage,
        chapterTitle,
        quote: text.slice(0, 280),
      },
      progressPct,
      chapterTitle,
      rect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      },
    });
  };

  // Exact PDF Paper Tinting CSS class per Section 3.4 of ui-ux-wireframes.md
  const tintClass = !themePrefs.pdfTintEnabled
    ? 'bg-white'
    : themePrefs.theme === 'sepia'
      ? 'pdf-tint-sepia'
      : themePrefs.theme === 'dark'
        ? 'pdf-tint-dark'
        : 'pdf-tint-light';

  return (
    <div
      ref={wrapperRef}
      className="flex h-full w-full flex-col items-center overflow-y-auto px-4 py-6"
    >
      {isScannedPage && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--ink-secondary)]">
          <AlertCircle className="size-3.5 text-[var(--accent-primary)]" />
          <span>{t('scannedPdfNotice')}</span>
        </div>
      )}

      <div
        data-testid="pdf-page-surface"
        data-pdf-tint={themePrefs.pdfTintEnabled ? themePrefs.theme : 'off'}
        className={cn(
          'relative overflow-hidden rounded-lg border border-[var(--border-subtle)] shadow-sm transition-colors',
          tintClass,
          pagePulseActive && !pulsingQuote && 'citation-pulse'
        )}
        style={{ width: pageSize.width, height: pageSize.height }}
      >
        <canvas ref={canvasRef} className="block" />

        {/* Selectable Text Layer Overlay */}
        <div
          ref={textLayerRef}
          onMouseUp={handleTextMouseUp}
          onTouchEnd={handleTextMouseUp}
          className="absolute inset-0 select-text overflow-hidden"
        >
          {decoratedSpans.map((span) => (
            <span
              key={span.id}
              style={{
                position: 'absolute',
                left: `${span.left}px`,
                top: `${span.top}px`,
                fontSize: `${span.fontSize}px`,
                minWidth: `${span.width}px`,
                lineHeight: 1.1,
                whiteSpace: 'pre',
                color: 'transparent',
                cursor: 'text',
              }}
              className={cn(
                span.highlightColor === 'amber' && 'highlight-amber',
                span.highlightColor === 'sage' && 'highlight-sage',
                span.highlightColor === 'sky' && 'highlight-sky',
                span.highlightColor === 'rose' && 'highlight-rose',
                span.isPulsing && 'citation-pulse'
              )}
            >
              {span.str}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
