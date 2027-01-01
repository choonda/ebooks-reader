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
import { buildPdfDocumentOptions, PDF_WORKER_SRC } from '@/lib/reader/pdf-options';
import { cn } from '@/lib/utils';
import type { Highlight, HighlightColor, Locator, ThemePrefs } from '@/types/domain';

interface PdfReaderViewProps {
  downloadUrl: string;
  initialLocator: Locator | null;
  themePrefs: ThemePrefs;
  zoom?: number;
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
    canvas?: HTMLCanvasElement | null;
    canvasContext?: CanvasRenderingContext2D;
    viewport: { width: number; height: number; transform: number[] };
    transform?: number[];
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
  destroy?: () => Promise<void>;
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

interface PdfPageItemProps {
  pdfDoc: PdfDocumentHandle;
  pageNumber: number;
  totalPages: number;
  containerWidth: number;
  defaultAspectRatio: number;
  tintClass: string;
  tintAttr: string;
  pageHighlights: Highlight[];
  pulsingQuote: string | null;
  isPagePulsing: boolean;
  isVisibleForRender: boolean;
  scannedNoticeLabel: string;
  registerPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
  onSelection: (selection: ReaderSelectionEvent | null) => void;
}

const PdfPageItem = React.memo(function PdfPageItem({
  pdfDoc,
  pageNumber,
  totalPages,
  containerWidth,
  defaultAspectRatio,
  tintClass,
  tintAttr,
  pageHighlights,
  pulsingQuote,
  isPagePulsing,
  isVisibleForRender,
  scannedNoticeLabel,
  registerPageRef,
  onSelection,
}: PdfPageItemProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const activeRenderTaskRef = React.useRef<{
    promise: Promise<void>;
    cancel?: () => void;
  } | null>(null);
  const [pageSize, setPageSize] = React.useState<{ width: number; height: number }>(() => ({
    width: containerWidth,
    height: Math.round(containerWidth * defaultAspectRatio),
  }));
  const [textSpans, setTextSpans] = React.useState<RenderedTextSpan[]>([]);
  const [isScannedPage, setIsScannedPage] = React.useState(false);

  // Keep placeholder aspect ratio synced with containerWidth before canvas finishes
  React.useEffect(() => {
    setPageSize((prev) => {
      const ratio = prev.width > 0 ? prev.height / prev.width : defaultAspectRatio;
      const nextHeight = Math.round(containerWidth * ratio);
      if (prev.width === containerWidth && prev.height === nextHeight) return prev;
      return { width: containerWidth, height: nextHeight };
    });
  }, [containerWidth, defaultAspectRatio]);

  React.useEffect(() => {
    if (!isVisibleForRender) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let currentRenderTask: { promise: Promise<void>; cancel?: () => void } | null = null;

    const renderPage = async () => {
      try {
        // Wait for any previous render task on this canvas to finish cancelling
        // before starting a new render (prevents pdfjs-dist v6 #canvasInUse errors).
        const prevTask = activeRenderTaskRef.current;
        if (prevTask) {
          try {
            prevTask.cancel?.();
          } catch {
            // Ignore cancel failures
          }
          try {
            await prevTask.promise;
          } catch {
            // Expected RenderingCancelledException
          }
          if (activeRenderTaskRef.current === prevTask) {
            activeRenderTaskRef.current = null;
          }
        }
        if (cancelled) return;

        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = containerWidth / baseViewport.width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        setPageSize({
          width: Math.round(viewport.width),
          height: Math.round(viewport.height),
        });

        const renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        currentRenderTask = renderTask;
        activeRenderTaskRef.current = renderTask;
        await renderTask.promise;
        if (activeRenderTaskRef.current === renderTask) {
          activeRenderTaskRef.current = null;
        }
        if (cancelled) return;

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

          spans.push({ id: i, str, left, top, fontSize, width });
        }

        setTextSpans(spans);
        setIsScannedPage(nonEmptyChars === 0);
      } catch (err) {
        const errName =
          err && typeof err === 'object' && 'name' in err
            ? String((err as { name?: unknown }).name)
            : '';
        if (!cancelled && errName !== 'RenderingCancelledException') {
          console.warn(`[PdfReaderView] Failed to render page ${pageNumber}:`, err);
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      try {
        currentRenderTask?.cancel?.();
      } catch {
        // Ignore cancel failures
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, isVisibleForRender]);

  const decoratedSpans = React.useMemo(() => {
    if (pageHighlights.length === 0 && !pulsingQuote) return textSpans;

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
    const progressPct = totalPages > 1 ? (pageNumber - 1) / (totalPages - 1) : 1;
    const chapterTitle = `Page ${pageNumber} / ${totalPages}`;

    onSelection({
      text,
      locator: {
        type: 'pdf',
        cfi: null,
        page: pageNumber,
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

  return (
    <div
      ref={(el) => registerPageRef(pageNumber, el)}
      data-page-number={pageNumber}
      data-testid="pdf-page-surface"
      data-pdf-tint={tintAttr}
      className={cn(
        'relative shrink-0 overflow-hidden rounded-md border border-[var(--border-subtle)] shadow-sm transition-colors',
        tintClass,
        isPagePulsing && !pulsingQuote && 'citation-pulse'
      )}
      style={{ width: `${pageSize.width}px`, height: `${pageSize.height}px` }}
    >
      {isScannedPage && isVisibleForRender && (
        <div className="pointer-events-none absolute top-2 left-2 z-20 flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--ink-secondary)]">
          <AlertCircle className="size-3 text-[var(--accent-primary)]" />
          <span>{scannedNoticeLabel}</span>
        </div>
      )}

      <canvas ref={canvasRef} className="block" />

      {/* Selectable Text Layer Overlay */}
      <div
        onMouseUp={handleTextMouseUp}
        onTouchEnd={() => {
          window.setTimeout(handleTextMouseUp, 80);
        }}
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

      {/* Subtle Page Number Footer Pill */}
      <div className="pointer-events-none absolute right-2 bottom-2 rounded bg-[var(--bg-surface)]/75 px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] backdrop-blur-xs">
        {pageNumber} / {totalPages}
      </div>
    </div>
  );
});

export default function PdfReaderView({
  downloadUrl,
  initialLocator,
  themePrefs,
  zoom = 1,
  highlights,
  onAdapterReady,
  onTocReady,
  onRelocate,
  onSelection,
  onError,
}: PdfReaderViewProps) {
  const t = useTranslations('reader');

  const wrapperRef = React.useRef<HTMLDivElement | null>(null);
  const pageRefs = React.useRef<Map<number, HTMLDivElement>>(new Map());
  const pdfDocRef = React.useRef<PdfDocumentHandle | null>(null);
  const loadingTaskRef = React.useRef<{ destroy?: () => Promise<void> } | null>(null);
  const didInitialScrollRef = React.useRef(false);

  const [pdfDoc, setPdfDoc] = React.useState<PdfDocumentHandle | null>(null);
  const [totalPages, setTotalPages] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState<number>(() =>
    initialLocator?.type === 'pdf' && initialLocator.page ? initialLocator.page : 1
  );
  const [defaultAspectRatio, setDefaultAspectRatio] = React.useState(1.414);
  const [containerWidth, setContainerWidth] = React.useState(760);
  const [renderWindowCenter, setRenderWindowCenter] = React.useState<number>(() =>
    initialLocator?.type === 'pdf' && initialLocator.page ? initialLocator.page : 1
  );
  const [pulsingPage, setPulsingPage] = React.useState<number | null>(null);
  const [pulsingQuote, setPulsingQuote] = React.useState<string | null>(null);

  const currentPageRef = React.useRef(currentPage);
  const totalPagesRef = React.useRef(totalPages);
  const pulseTimerRef = React.useRef<number | null>(null);

  currentPageRef.current = currentPage;
  totalPagesRef.current = totalPages;

  const registerPageRef = React.useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageRefs.current.set(pageNumber, el);
      } else {
        pageRefs.current.delete(pageNumber);
      }
    },
    []
  );

  const scrollToPage = React.useCallback(
    (pageNum: number, behavior: ScrollBehavior = 'smooth') => {
      const clamped = Math.min(totalPagesRef.current || 1, Math.max(1, pageNum));
      setCurrentPage(clamped);
      setRenderWindowCenter(clamped);
      const target = pageRefs.current.get(clamped);
      if (target) {
        target.scrollIntoView({ behavior, block: 'start' });
      }
    },
    []
  );

  // Observe available width so every full PDF page fits cleanly without clipping
  React.useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateWidth = (width: number) => {
      const horizontalPadding = width < 640 ? 16 : 32;
      const nextWidth = Math.max(280, Math.min(860, Math.floor(width - horizontalPadding)));
      setContainerWidth(nextWidth);
    };

    updateWidth(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        updateWidth(entry.contentRect.width);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Load PDF document via pdfjs-dist
  React.useEffect(() => {
    let cancelled = false;
    didInitialScrollRef.current = false;

    const loadDocument = async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

        const loadingTask = pdfjsLib.getDocument(buildPdfDocumentOptions(downloadUrl));
        loadingTaskRef.current = loadingTask as unknown as {
          destroy?: () => Promise<void>;
        };
        const doc = (await loadingTask.promise) as unknown as PdfDocumentHandle;
        if (cancelled) {
          if (typeof loadingTask.destroy === 'function') {
            void loadingTask.destroy();
          }
          return;
        }

        // Probe first page aspect ratio for accurate vertical placeholders
        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (vp.width > 0 && vp.height > 0) {
            setDefaultAspectRatio(vp.height / vp.width);
          }
        } catch {
          // Keep A4 fallback ratio
        }

        pdfDocRef.current = doc;
        setPdfDoc(doc);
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
        setRenderWindowCenter(startPage);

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
              scrollToPage(locator.page, 'smooth');
            }
          },
          goToTocItem: async (item: TocItem) => {
            if (item.page) {
              scrollToPage(item.page, 'smooth');
            }
          },
          next: async () => {
            scrollToPage(currentPageRef.current + 1, 'smooth');
          },
          prev: async () => {
            scrollToPage(currentPageRef.current - 1, 'smooth');
          },
          flashHighlight: (locator: Locator, durationMs = 2500) => {
            if (pulseTimerRef.current) {
              window.clearTimeout(pulseTimerRef.current);
            }
            setPulsingPage(locator.page ?? currentPageRef.current);
            setPulsingQuote(locator.quote?.trim() || null);
            pulseTimerRef.current = window.setTimeout(() => {
              setPulsingPage(null);
              setPulsingQuote(null);
            }, durationMs);
          },
          renderHighlights: () => {},
          applyTheme: () => {},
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
      if (loadingTaskRef.current && typeof loadingTaskRef.current.destroy === 'function') {
        void loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      } else if (pdfDocRef.current && typeof pdfDocRef.current.destroy === 'function') {
        void pdfDocRef.current.destroy();
      }
      pdfDocRef.current = null;
    };
    // Intentionally load document once per downloadUrl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloadUrl]);

  // Jump to initial locator page once page elements mount
  React.useEffect(() => {
    if (!pdfDoc || totalPages === 0 || didInitialScrollRef.current) return;
    didInitialScrollRef.current = true;
    if (currentPage > 1) {
      requestAnimationFrame(() => {
        scrollToPage(currentPage, 'auto');
      });
    }
  }, [pdfDoc, totalPages, currentPage, scrollToPage]);

  // Track visible page smoothly while scrolling vertically
  React.useEffect(() => {
    const root = wrapperRef.current;
    if (!root || totalPages === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const p = Number(entry.target.getAttribute('data-page-number'));
          if (!Number.isFinite(p)) continue;
          if (entry.isIntersecting) {
            ratios.set(p, entry.intersectionRatio);
          } else {
            ratios.delete(p);
          }
        }

        let bestPage = currentPageRef.current;
        let bestRatio = -1;
        for (const [p, ratio] of ratios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestPage = p;
          }
        }

        if (bestRatio >= 0) {
          setRenderWindowCenter(bestPage);
          if (bestPage !== currentPageRef.current) {
            setCurrentPage(bestPage);
          }
        }
      },
      {
        root,
        threshold: [0.1, 0.25, 0.5, 0.75],
      }
    );

    for (const el of pageRefs.current.values()) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [pdfDoc, totalPages]);

  // Report current page & reading progress upstream whenever currentPage changes
  React.useEffect(() => {
    if (totalPages === 0) return;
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
  }, [currentPage, totalPages, onRelocate]);

  const highlightsByPage = React.useMemo(() => {
    const map = new Map<number, Highlight[]>();
    for (const hl of highlights) {
      if (hl.locator.type === 'pdf' && hl.locator.page) {
        const list = map.get(hl.locator.page) ?? [];
        list.push(hl);
        map.set(hl.locator.page, list);
      }
    }
    return map;
  }, [highlights]);

  const tintClass = !themePrefs.pdfTintEnabled
    ? 'bg-white'
    : themePrefs.theme === 'sepia'
      ? 'pdf-tint-sepia'
      : themePrefs.theme === 'dark'
        ? 'pdf-tint-dark'
        : 'pdf-tint-light';

  const tintAttr = themePrefs.pdfTintEnabled ? themePrefs.theme : 'off';

  const pageNumbers = React.useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages]
  );

  const safeZoom = Math.min(2.0, Math.max(0.75, zoom));
  const renderedWidth = Math.round(containerWidth * safeZoom);

  return (
    <div
      ref={wrapperRef}
      data-testid="pdf-scroll-container"
      className={cn(
        'flex h-full w-full flex-col gap-4 overflow-y-auto overscroll-contain px-2 py-4 sm:px-4 sm:py-6',
        safeZoom > 1 ? 'items-start overflow-x-auto' : 'items-center'
      )}
    >
      {pdfDoc &&
        pageNumbers.map((pageNumber) => {
          const isVisibleForRender = Math.abs(pageNumber - renderWindowCenter) <= 3;
          return (
            <PdfPageItem
              key={pageNumber}
              pdfDoc={pdfDoc}
              pageNumber={pageNumber}
              totalPages={totalPages}
              containerWidth={renderedWidth}
              defaultAspectRatio={defaultAspectRatio}
              tintClass={tintClass}
              tintAttr={tintAttr}
              pageHighlights={highlightsByPage.get(pageNumber) ?? []}
              pulsingQuote={pulsingPage === pageNumber ? pulsingQuote : null}
              isPagePulsing={pulsingPage === pageNumber}
              isVisibleForRender={isVisibleForRender}
              scannedNoticeLabel={t('scannedPdfNotice')}
              registerPageRef={registerPageRef}
              onSelection={onSelection}
            />
          );
        })}
    </div>
  );
}
