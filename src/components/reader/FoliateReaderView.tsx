'use client';

import * as React from 'react';
import type {
  FoliateLocationDetail,
  FoliateTocItem,
  FoliateViewElement,
} from 'foliate-js/view.js';
import type {
  ReaderAdapter,
  ReaderLocationState,
  ReaderSelectionEvent,
  TocItem,
} from '@/lib/reader/adapter';
import type { Highlight, HighlightColor, Locator, ThemePrefs } from '@/types/domain';

interface FoliateReaderViewProps {
  downloadUrl: string;
  initialLocator: Locator | null;
  themePrefs: ThemePrefs;
  flowMode: 'paginated' | 'scrolled';
  highlights: Highlight[];
  onAdapterReady: (adapter: ReaderAdapter) => void;
  onTocReady: (toc: TocItem[]) => void;
  onRelocate: (state: ReaderLocationState) => void;
  onSelection: (selection: ReaderSelectionEvent | null) => void;
  onHighlightClick?: (highlight: Highlight) => void;
  onError: (message: string) => void;
}

const HIGHLIGHT_FILL: Record<HighlightColor, string> = {
  amber: 'rgba(245, 158, 11, 0.34)',
  sage: 'rgba(101, 163, 13, 0.26)',
  sky: 'rgba(14, 165, 233, 0.26)',
  rose: 'rgba(244, 63, 94, 0.24)',
};

function convertTocItems(items: FoliateTocItem[] | undefined, prefix = 'toc'): TocItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((item, idx) => ({
    id: `${prefix}-${idx}`,
    label: item.label?.trim() || `Section ${idx + 1}`,
    href: item.href,
    subitems: item.subitems ? convertTocItems(item.subitems, `${prefix}-${idx}`) : undefined,
  }));
}

function buildFoliateCss(prefs: ThemePrefs): string {
  const palette =
    prefs.theme === 'dark'
      ? { bg: '#1B1A18', fg: '#E7E2D8', link: '#D98A4E' }
      : prefs.theme === 'sepia'
        ? { bg: '#F3EAD8', fg: '#3B3126', link: '#9E4722' }
        : { bg: '#FBF9F5', fg: '#24211D', link: '#B4532A' };

  const fontStack =
    prefs.fontFamily === 'sans'
      ? '"Inter", "Noto Sans SC", system-ui, -apple-system, sans-serif'
      : '"Newsreader", Georgia, "Noto Serif SC", "Songti SC", serif';

  return `
    @namespace epub "http://www.idpf.org/2007/ops";
    html, body {
      background-color: ${palette.bg} !important;
      color: ${palette.fg} !important;
      font-family: ${fontStack} !important;
      font-size: ${prefs.fontSize}px !important;
      line-height: ${prefs.lineHeight} !important;
      text-rendering: optimizeLegibility;
      -webkit-font-smoothing: antialiased;
    }
    p, li, blockquote, div, span {
      color: inherit;
      line-height: inherit;
    }
    a, a:link, a:visited {
      color: ${palette.link} !important;
    }
    img, svg {
      max-width: 100%;
      height: auto;
    }
  `;
}

export default function FoliateReaderView({
  downloadUrl,
  initialLocator,
  themePrefs,
  flowMode,
  highlights,
  onAdapterReady,
  onTocReady,
  onRelocate,
  onSelection,
  onHighlightClick,
  onError,
}: FoliateReaderViewProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const viewRef = React.useRef<FoliateViewElement | null>(null);
  const highlightsRef = React.useRef<Highlight[]>(highlights);
  const themePrefsRef = React.useRef<ThemePrefs>(themePrefs);
  const flowModeRef = React.useRef<'paginated' | 'scrolled'>(flowMode);
  const latestLocationRef = React.useRef<{ progressPct: number; chapterTitle: string }>({
    progressPct: 0,
    chapterTitle: '',
  });
  const drawnCfisRef = React.useRef<Set<string>>(new Set());
  const pulseTimerRef = React.useRef<number | null>(null);
  const [pulseActive, setPulseActive] = React.useState(false);

  highlightsRef.current = highlights;
  themePrefsRef.current = themePrefs;
  flowModeRef.current = flowMode;

  const syncHighlightsToView = React.useCallback((nextHighlights: Highlight[]) => {
    const view = viewRef.current;
    if (!view) return;

    const nextCfis = new Set<string>();
    for (const hl of nextHighlights) {
      if (hl.locator.type === 'epub' && hl.locator.cfi) {
        nextCfis.add(hl.locator.cfi);
      }
    }

    for (const oldCfi of drawnCfisRef.current) {
      if (!nextCfis.has(oldCfi)) {
        void view.deleteAnnotation({ value: oldCfi }).catch(() => {});
      }
    }

    for (const hl of nextHighlights) {
      if (hl.locator.type === 'epub' && hl.locator.cfi) {
        void view
          .addAnnotation({
            value: hl.locator.cfi,
            color: hl.color,
            id: hl.id,
          })
          .catch(() => {});
      }
    }

    drawnCfisRef.current = nextCfis;
  }, []);

  // Re-apply theme styles whenever typography or color theme changes
  React.useEffect(() => {
    const view = viewRef.current;
    if (!view?.renderer?.setStyles) return;
    view.renderer.setStyles(buildFoliateCss(themePrefs));
  }, [themePrefs]);

  // Re-apply flow mode (paginated vs scrolled)
  React.useEffect(() => {
    const view = viewRef.current;
    if (!view?.renderer) return;
    view.renderer.setAttribute('flow', flowMode);
    if (flowMode === 'paginated') {
      const isCompact = typeof window !== 'undefined' && window.innerWidth < 640;
      view.renderer.setAttribute('max-column-count', '1');
      view.renderer.setAttribute('max-inline-size', '720px');
      view.renderer.setAttribute('gap', isCompact ? '4%' : '6%');
    } else {
      view.renderer.setAttribute('max-inline-size', '740px');
    }
  }, [flowMode]);

  // Re-sync highlights whenever the list updates
  React.useEffect(() => {
    syncHighlightsToView(highlights);
  }, [highlights, syncHighlightsToView]);

  React.useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;

    const mountReader = async () => {
      try {
        await import('foliate-js/view.js');
        const { Overlayer } = await import('foliate-js/overlayer.js');

        if (cancelled) return;

        const res = await fetch(downloadUrl);
        if (!res.ok) {
          throw new Error(`Failed to fetch EPUB file (HTTP ${res.status}).`);
        }
        const blob = await res.blob();
        const file = new File([blob], 'book.epub', {
          type: 'application/epub+zip',
        });

        if (cancelled) return;

        const view = document.createElement('foliate-view') as FoliateViewElement;
        view.style.width = '100%';
        view.style.height = '100%';
        view.style.display = 'block';

        container.innerHTML = '';
        container.appendChild(view);
        viewRef.current = view;

        // Draw highlight overlays with our Warm Editorial swatch palette
        view.addEventListener('draw-annotation', (event) => {
          const detail = (event as CustomEvent).detail as {
            draw: (fn: typeof Overlayer.highlight, opts?: { color?: string }) => void;
            annotation: { value: string; color?: string };
          };
          const colorKey = (detail.annotation.color ?? 'amber') as HighlightColor | 'pulse';
          const fillColor =
            colorKey === 'pulse'
              ? 'rgba(217, 138, 78, 0.55)'
              : (HIGHLIGHT_FILL[colorKey] ?? HIGHLIGHT_FILL.amber);
          detail.draw(Overlayer.highlight, { color: fillColor });
        });

        view.addEventListener('show-annotation', (event) => {
          const detail = (event as CustomEvent).detail as { value?: string };
          if (!detail.value || !onHighlightClick) return;
          const matched = highlightsRef.current.find(
            (hl) => hl.locator.type === 'epub' && hl.locator.cfi === detail.value
          );
          if (matched) {
            onHighlightClick(matched);
          }
        });

        view.addEventListener('create-overlay', () => {
          syncHighlightsToView(highlightsRef.current);
        });

        view.addEventListener('relocate', (event) => {
          const detail = (event as CustomEvent<FoliateLocationDetail>).detail;
          const cfi = detail.cfi ?? '';
          const progressPct =
            typeof detail.fraction === 'number' && !Number.isNaN(detail.fraction)
              ? Math.min(1, Math.max(0, detail.fraction))
              : 0;
          const chapterTitle = detail.tocItem?.label?.trim() ?? '';

          latestLocationRef.current = { progressPct, chapterTitle };

          if (cfi) {
            onRelocate({
              locator: {
                type: 'epub',
                cfi,
                page: null,
                chapterTitle: chapterTitle || null,
              },
              progressPct,
              chapterTitle,
            });
          }
        });

        view.addEventListener('load', (event) => {
          const detail = (event as CustomEvent<{ doc: Document; index: number }>).detail;
          const { doc, index } = detail;

          const emitSelection = () => {
            const sel = doc.getSelection();
            if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
              onSelection(null);
              return;
            }
            const text = sel.toString().trim();
            if (!text) {
              onSelection(null);
              return;
            }
            try {
              const range = sel.getRangeAt(0);
              const cfi = view.getCFI(index, range);
              const rangeRect = range.getBoundingClientRect();
              const frameEl = doc.defaultView?.frameElement as HTMLElement | null;
              const frameRect = frameEl?.getBoundingClientRect() ?? {
                top: 0,
                left: 0,
              };

              onSelection({
                text,
                locator: {
                  type: 'epub',
                  cfi,
                  page: null,
                  chapterTitle: latestLocationRef.current.chapterTitle || null,
                  quote: text.slice(0, 280),
                },
                progressPct: latestLocationRef.current.progressPct,
                chapterTitle: latestLocationRef.current.chapterTitle,
                rect: {
                  top: frameRect.top + rangeRect.top,
                  left: frameRect.left + rangeRect.left,
                  width: rangeRect.width,
                  height: rangeRect.height,
                },
              });
            } catch {
              onSelection(null);
            }
          };

          doc.addEventListener('mouseup', () => {
            window.setTimeout(emitSelection, 20);
          });

          let touchStartX: number | null = null;
          let touchStartY: number | null = null;
          let touchHadSelection = false;

          doc.addEventListener(
            'touchstart',
            (te) => {
              if (te.touches.length !== 1) {
                touchStartX = null;
                touchStartY = null;
                return;
              }
              const sel = doc.getSelection();
              touchHadSelection = Boolean(sel && !sel.isCollapsed);
              touchStartX = te.touches[0].clientX;
              touchStartY = te.touches[0].clientY;
            },
            { passive: true }
          );

          doc.addEventListener('touchend', (te) => {
            const startX = touchStartX;
            const startY = touchStartY;
            touchStartX = null;
            touchStartY = null;

            const sel = doc.getSelection();
            const hasSelectionNow = Boolean(sel && !sel.isCollapsed);

            if (
              flowModeRef.current === 'paginated' &&
              startX !== null &&
              startY !== null &&
              !touchHadSelection &&
              !hasSelectionNow &&
              te.changedTouches.length === 1
            ) {
              const dx = te.changedTouches[0].clientX - startX;
              const dy = te.changedTouches[0].clientY - startY;
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                if (dx < 0) {
                  void view.next();
                } else {
                  void view.prev();
                }
                return;
              }
            }

            window.setTimeout(emitSelection, 80);
          });
        });

        await view.open(file);
        if (cancelled) {
          view.close();
          return;
        }

        if (view.renderer) {
          view.renderer.setAttribute('flow', flowMode);
          view.renderer.setAttribute('max-column-count', '1');
          view.renderer.setAttribute('max-inline-size', '720px');
          view.renderer.setStyles?.(buildFoliateCss(themePrefsRef.current));
        }

        onTocReady(convertTocItems(view.book?.toc));

        const initialCfi =
          initialLocator?.type === 'epub' && initialLocator.cfi
            ? initialLocator.cfi
            : undefined;

        await view.init({
          lastLocation: initialCfi,
          showTextStart: !initialCfi,
        });

        syncHighlightsToView(highlightsRef.current);

        const adapter: ReaderAdapter = {
          goTo: async (locator: Locator) => {
            if (locator.type === 'epub' && locator.cfi) {
              await view.goTo(locator.cfi);
            }
          },
          goToTocItem: async (item: TocItem) => {
            if (item.href) {
              await view.goTo(item.href);
            }
          },
          next: async () => {
            await view.next();
          },
          prev: async () => {
            await view.prev();
          },
          flashHighlight: (locator: Locator, durationMs = 2500) => {
            if (pulseTimerRef.current) {
              window.clearTimeout(pulseTimerRef.current);
            }
            setPulseActive(true);

            if (locator.type === 'epub' && locator.cfi) {
              const targetCfi = locator.cfi;
              void view
                .addAnnotation({ value: targetCfi, color: 'pulse' })
                .catch(() => {});

              pulseTimerRef.current = window.setTimeout(() => {
                setPulseActive(false);
                const permanent = highlightsRef.current.find(
                  (h) => h.locator.type === 'epub' && h.locator.cfi === targetCfi
                );
                if (permanent) {
                  void view
                    .addAnnotation({ value: targetCfi, color: permanent.color })
                    .catch(() => {});
                } else {
                  void view.deleteAnnotation({ value: targetCfi }).catch(() => {});
                }
              }, durationMs);
            } else {
              pulseTimerRef.current = window.setTimeout(() => {
                setPulseActive(false);
              }, durationMs);
            }
          },
          renderHighlights: (next) => {
            syncHighlightsToView(next);
          },
          applyTheme: (nextPrefs) => {
            view.renderer?.setStyles?.(buildFoliateCss(nextPrefs));
          },
          clearSelection: () => {
            const contents = view.renderer?.getContents?.() ?? [];
            for (const item of contents) {
              item.doc?.getSelection()?.removeAllRanges();
            }
          },
        };

        onAdapterReady(adapter);
      } catch (err) {
        if (!cancelled) {
          onError(
            err instanceof Error ? err.message : 'Unable to open EPUB document.'
          );
        }
      }
    };

    void mountReader();

    return () => {
      cancelled = true;
      if (pulseTimerRef.current) {
        window.clearTimeout(pulseTimerRef.current);
      }
      if (viewRef.current) {
        try {
          viewRef.current.close();
        } catch {
          // Ignore unmount teardown errors
        }
        viewRef.current = null;
      }
    };
    // Intentionally initialize once per downloadUrl
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloadUrl]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${pulseActive ? 'citation-pulse' : ''}`}
      data-testid="foliate-reader-container"
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
