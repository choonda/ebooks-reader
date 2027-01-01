'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minimize2,
  X,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from '@/components/providers/ThemeProvider';
import {
  ReaderAiPanel,
  type PendingExplainRequest,
} from '@/components/reader/ReaderAiPanel';
import { ReaderTocPanel } from '@/components/reader/ReaderTocPanel';
import { ReaderToolbar } from '@/components/reader/ReaderToolbar';
import { SelectionPopover } from '@/components/reader/SelectionPopover';
import { Button } from '@/components/ui/button';
import { useReadingHeartbeat } from '@/hooks/useReadingHeartbeat';
import type {
  ReaderAdapter,
  ReaderLocationState,
  ReaderSelectionEvent,
  TocItem,
} from '@/lib/reader/adapter';
import { cn } from '@/lib/utils';
import {
  DEFAULT_THEME_PREFS,
  type Book,
  type CitationItem,
  type Highlight,
  type HighlightColor,
  type Locator,
  type Tag,
  type ThemePrefs,
} from '@/types/domain';

const FoliateReaderView = dynamic(
  () => import('@/components/reader/FoliateReaderView'),
  { ssr: false }
);

const PdfReaderView = dynamic(
  () => import('@/components/reader/PdfReaderView'),
  { ssr: false }
);

interface ReaderShellProps {
  book: Book;
  initialDownloadUrl: string | null;
  initialJumpLocator: Locator | null;
  initialHighlights: Highlight[];
  initialTags: Tag[];
  initialThemePrefs: ThemePrefs;
  supabaseConfigured: boolean;
}

export function ReaderShell({
  book,
  initialDownloadUrl,
  initialJumpLocator,
  initialHighlights,
  initialTags,
  initialThemePrefs,
  supabaseConfigured,
}: ReaderShellProps) {
  const t = useTranslations('reader');
  const { setTheme } = useTheme();

  const adapterRef = React.useRef<ReaderAdapter | null>(null);
  const progressSyncTimerRef = React.useRef<number | null>(null);
  const prefsSyncTimerRef = React.useRef<number | null>(null);
  const latestLocationRef = React.useRef<{
    progressPct: number;
    lastLocator: Locator | null;
  }>({
    progressPct: book.progressPct,
    lastLocator: book.lastLocator,
  });
  const dirtyLocationRef = React.useRef(false);
  const nonPureLayoutRef = React.useRef<'two-panel' | 'three-panel'>(
    initialThemePrefs.layoutMode === 'three-panel' ? 'three-panel' : 'two-panel'
  );

  const [downloadUrl, setDownloadUrl] = React.useState<string | null>(
    initialDownloadUrl
  );
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [isReady, setIsReady] = React.useState(false);

  const [themePrefs, setThemePrefs] = React.useState<ThemePrefs>({
    ...DEFAULT_THEME_PREFS,
    ...initialThemePrefs,
  });
  const [flowMode, setFlowMode] = React.useState<'paginated' | 'scrolled'>(
    'paginated'
  );
  const [pdfZoom, setPdfZoom] = React.useState<number>(1);

  const [toc, setToc] = React.useState<TocItem[]>([]);
  const [leftTab, setLeftTab] = React.useState<'toc' | 'notes'>('toc');
  const [highlights, setHighlights] = React.useState<Highlight[]>(initialHighlights);
  const [tags] = React.useState<Tag[]>(initialTags);
  const [selection, setSelection] = React.useState<ReaderSelectionEvent | null>(null);
  const [isSavingHighlight, setIsSavingHighlight] = React.useState(false);

  const [chapterTitle, setChapterTitle] = React.useState<string>(
    book.lastLocator?.chapterTitle ?? ''
  );
  const [progressPct, setProgressPct] = React.useState<number>(book.progressPct);
  const [pendingExplain, setPendingExplain] =
    React.useState<PendingExplainRequest | null>(null);

  // Mobile Bottom Sheet state + swipe gesture tracking
  const [mobileSheetOpen, setMobileSheetOpen] = React.useState(false);
  const [mobileSheetTab, setMobileSheetTab] = React.useState<'toc' | 'notes' | 'ai'>(
    'ai'
  );
  const touchStartYRef = React.useRef<number | null>(null);

  // Sync HTML theme attribute on mount & changes
  React.useEffect(() => {
    setTheme(themePrefs.theme);
  }, [themePrefs.theme, setTheme]);

  // Visibility- and idle-aware active reading duration heartbeat (FR-STAT-01)
  useReadingHeartbeat({
    bookId: book.id,
    enabled: supabaseConfigured && isReady,
  });

  // Fetch signed download URL client-side if not preloaded
  React.useEffect(() => {
    if (downloadUrl || !supabaseConfigured) return;

    let cancelled = false;
    void fetch(`/api/books/${book.id}/download-url`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error?.message ?? t('loadError'));
        }
        if (!cancelled) {
          setDownloadUrl(data.downloadUrl);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('loadError'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [book.id, downloadUrl, supabaseConfigured, t]);

  // Flush reading progress cleanly
  const flushProgress = React.useCallback(
    (useKeepalive = false) => {
      if (!supabaseConfigured || !dirtyLocationRef.current) return;
      const { progressPct: pct, lastLocator } = latestLocationRef.current;
      if (!lastLocator) return;

      dirtyLocationRef.current = false;
      const nextStatus = pct >= 0.98 ? 'finished' : 'reading';

      void fetch(`/api/books/${book.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        keepalive: useKeepalive,
        body: JSON.stringify({
          progressPct: pct,
          lastLocator,
          status: nextStatus,
        }),
      }).catch(() => {});
    },
    [book.id, supabaseConfigured]
  );

  // Flush on pagehide & visibilitychange (NFR-REL-02)
  React.useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushProgress(true);
      }
    };
    const handlePageHide = () => {
      flushProgress(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      if (progressSyncTimerRef.current) {
        window.clearTimeout(progressSyncTimerRef.current);
      }
      if (prefsSyncTimerRef.current) {
        window.clearTimeout(prefsSyncTimerRef.current);
      }
      flushProgress(true);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushProgress]);

  const handleUpdateThemePrefs = React.useCallback(
    (patch: Partial<ThemePrefs>) => {
      setThemePrefs((prev) => {
        const next: ThemePrefs = { ...prev, ...patch };
        if (next.layoutMode !== 'pure') {
          nonPureLayoutRef.current = next.layoutMode;
        }
        adapterRef.current?.applyTheme(next);

        if (supabaseConfigured) {
          if (prefsSyncTimerRef.current) {
            window.clearTimeout(prefsSyncTimerRef.current);
          }
          prefsSyncTimerRef.current = window.setTimeout(() => {
            void fetch('/api/settings', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ themePrefs: next }),
            }).catch(() => {});
          }, 600);
        }

        return next;
      });
    },
    [supabaseConfigured]
  );

  // Desktop keyboard shortcuts: F toggles Zero-Chrome Pure Paper; Arrow keys flip pages
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleUpdateThemePrefs({
          layoutMode:
            themePrefs.layoutMode === 'pure' ? nonPureLayoutRef.current : 'pure',
        });
      } else if (e.key === 'Escape' && themePrefs.layoutMode === 'pure') {
        handleUpdateThemePrefs({ layoutMode: nonPureLayoutRef.current });
      } else if (e.key === 'ArrowRight') {
        void adapterRef.current?.next();
      } else if (e.key === 'ArrowLeft') {
        void adapterRef.current?.prev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUpdateThemePrefs, themePrefs.layoutMode]);

  const handleAdapterReady = React.useCallback(
    (adapter: ReaderAdapter) => {
      adapterRef.current = adapter;
      setIsReady(true);

      if (initialJumpLocator) {
        void adapter.goTo(initialJumpLocator).then(() => {
          adapter.flashHighlight(initialJumpLocator, 2500);
        });
      }
    },
    [initialJumpLocator]
  );

  const handleRelocate = React.useCallback(
    (state: ReaderLocationState) => {
      setProgressPct(state.progressPct);
      setChapterTitle(state.chapterTitle);
      latestLocationRef.current = {
        progressPct: state.progressPct,
        lastLocator: state.locator,
      };
      dirtyLocationRef.current = true;

      if (progressSyncTimerRef.current) {
        window.clearTimeout(progressSyncTimerRef.current);
      }
      progressSyncTimerRef.current = window.setTimeout(() => {
        flushProgress(false);
      }, 2000);
    },
    [flushProgress]
  );

  const handleCreateHighlight = async (payload: {
    color: HighlightColor;
    noteText: string;
    tagIds: string[];
  }) => {
    if (!selection) return;
    setIsSavingHighlight(true);

    try {
      const res = await fetch('/api/highlights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId: book.id,
          color: payload.color,
          quoteText: selection.text,
          noteText: payload.noteText,
          chapterTitle: selection.chapterTitle,
          locator: selection.locator,
          progressPct: selection.progressPct,
          tagIds: payload.tagIds,
        }),
      });

      const created = await res.json();
      if (res.ok) {
        setHighlights((prev) => [created as Highlight, ...prev]);
        setSelection(null);
        adapterRef.current?.clearSelection();
      }
    } finally {
      setIsSavingHighlight(false);
    }
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    const res = await fetch(`/api/highlights/${highlightId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setHighlights((prev) => prev.filter((h) => h.id !== highlightId));
    }
  };

  const handleSelectHighlight = (hl: Highlight) => {
    setMobileSheetOpen(false);
    void adapterRef.current?.goTo(hl.locator).then(() => {
      adapterRef.current?.flashHighlight(hl.locator, 2500);
    });
  };

  const handleSelectToc = (item: TocItem) => {
    setMobileSheetOpen(false);
    void adapterRef.current?.goToTocItem(item);
  };

  const handleQuickAiAction = (
    mode: 'explain' | 'translate',
    selectedText: string
  ) => {
    setPendingExplain({ id: Date.now(), mode, selectedText });
    setSelection(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetTab('ai');
      setMobileSheetOpen(true);
    } else {
      handleUpdateThemePrefs({ layoutMode: 'three-panel' });
    }
  };

  const handleJumpToCitation = (citation: CitationItem) => {
    setMobileSheetOpen(false);
    void adapterRef.current?.goTo(citation.locator).then(() => {
      adapterRef.current?.flashHighlight(citation.locator, 2500);
    });
  };

  const isPureMode = themePrefs.layoutMode === 'pure';
  const showLeftPanel =
    themePrefs.layoutMode === 'two-panel' ||
    themePrefs.layoutMode === 'three-panel';
  const showRightPanel = themePrefs.layoutMode === 'three-panel';
  const initialLocator = initialJumpLocator ?? book.lastLocator;
  const progressPercent = Math.round(Math.min(1, Math.max(0, progressPct)) * 100);

  return (
    <div
      data-layout-mode={themePrefs.layoutMode}
      className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)]"
    >
      {/* Top Toolbar (Hidden in Pure Zero-Chrome Mode) */}
      {!isPureMode && (
        <ReaderToolbar
          bookTitle={book.title}
          bookFormat={book.format}
          chapterTitle={chapterTitle}
          progressPct={progressPct}
          themePrefs={themePrefs}
          flowMode={flowMode}
          pdfZoom={pdfZoom}
          onUpdateThemePrefs={handleUpdateThemePrefs}
          onChangeFlowMode={setFlowMode}
          onChangePdfZoom={setPdfZoom}
          onEnterPureMode={() => handleUpdateThemePrefs({ layoutMode: 'pure' })}
          onOpenMobileSheet={(tab) => {
            setMobileSheetTab(tab);
            setMobileSheetOpen(true);
          }}
        />
      )}

      {/* Floating Exit-Pure Pill */}
      {isPureMode && (
        <div className="fixed top-[calc(0.75rem+env(safe-area-inset-top))] right-3 z-40">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              handleUpdateThemePrefs({ layoutMode: nonPureLayoutRef.current })
            }
            className="opacity-70 shadow-sm hover:opacity-100"
          >
            <Minimize2 className="size-3.5" />
            <span>{t('exitPureMode')}</span>
          </Button>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Companion Panel (TOC + Highlights) */}
        {showLeftPanel && (
          <aside
            data-testid="reader-left-panel"
            className="hidden h-full w-72 shrink-0 border-r border-[var(--border-subtle)] lg:block"
          >
            <ReaderTocPanel
              toc={toc}
              highlights={highlights}
              tags={tags}
              activeTab={leftTab}
              onTabChange={setLeftTab}
              onSelectToc={handleSelectToc}
              onSelectHighlight={handleSelectHighlight}
              onDeleteHighlight={handleDeleteHighlight}
            />
          </aside>
        )}

        {/* Center Reading Canvas */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
          {!supabaseConfigured ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <AlertCircle className="size-8 text-[var(--accent-primary)]" />
              <p className="max-w-md text-sm text-[var(--ink-secondary)]">
                {t('unconfiguredHint')}
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href="/library">
                  <ArrowLeft className="size-4" />
                  <span>{t('backToLibrary')}</span>
                </Link>
              </Button>
            </div>
          ) : loadError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
              <AlertCircle className="size-8 text-[var(--badge-failed-fg)]" />
              <p className="max-w-md text-sm text-[var(--ink-secondary)]">
                {loadError}
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href="/library">
                  <ArrowLeft className="size-4" />
                  <span>{t('backToLibrary')}</span>
                </Link>
              </Button>
            </div>
          ) : !downloadUrl ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-sm text-[var(--ink-secondary)]">
              <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" />
              <span>{t('loadingBook')}</span>
            </div>
          ) : (
            <div className="relative flex-1 overflow-hidden">
              {!isReady && (
                <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg-canvas)]/80">
                  <div className="flex items-center gap-2 text-sm text-[var(--ink-secondary)]">
                    <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" />
                    <span>{t('loadingBook')}</span>
                  </div>
                </div>
              )}

              {book.format === 'epub' ? (
                <FoliateReaderView
                  downloadUrl={downloadUrl}
                  initialLocator={initialLocator}
                  themePrefs={themePrefs}
                  flowMode={flowMode}
                  highlights={highlights}
                  onAdapterReady={handleAdapterReady}
                  onTocReady={setToc}
                  onRelocate={handleRelocate}
                  onSelection={setSelection}
                  onError={setLoadError}
                />
              ) : (
                <PdfReaderView
                  downloadUrl={downloadUrl}
                  initialLocator={initialLocator}
                  themePrefs={themePrefs}
                  zoom={pdfZoom}
                  highlights={highlights}
                  onAdapterReady={handleAdapterReady}
                  onTocReady={setToc}
                  onRelocate={handleRelocate}
                  onSelection={setSelection}
                  onError={setLoadError}
                />
              )}

              {/* Mobile / Tablet Tap-Zone Pagination (< 1024px) — paginated EPUB only so scrolling stays smooth */}
              {book.format === 'epub' && flowMode === 'paginated' && (
                <>
                  <button
                    type="button"
                    aria-label={t('prevPage')}
                    onClick={() => void adapterRef.current?.prev()}
                    className={cn(
                      'fixed left-0 z-20 w-[14%] cursor-pointer bg-transparent active:bg-[var(--ink-primary)]/5 lg:hidden',
                      isPureMode ? 'top-0 bottom-0' : 'top-14 bottom-12'
                    )}
                  />
                  <button
                    type="button"
                    aria-label={t('nextPage')}
                    onClick={() => void adapterRef.current?.next()}
                    className={cn(
                      'fixed right-0 z-20 w-[14%] cursor-pointer bg-transparent active:bg-[var(--ink-primary)]/5 lg:hidden',
                      isPureMode ? 'top-0 bottom-0' : 'top-14 bottom-12'
                    )}
                  />
                </>
              )}

              {/* Desktop Subtle Edge Pagination Buttons */}
              <button
                type="button"
                aria-label={t('prevPage')}
                onClick={() => void adapterRef.current?.prev()}
                className="absolute top-1/2 left-2 z-20 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 text-[var(--ink-secondary)] opacity-0 shadow-xs backdrop-blur-xs transition-opacity hover:opacity-100 focus:opacity-100 lg:flex"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                aria-label={t('nextPage')}
                onClick={() => void adapterRef.current?.next()}
                className="absolute top-1/2 right-2 z-20 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 text-[var(--ink-secondary)] opacity-0 shadow-xs backdrop-blur-xs transition-opacity hover:opacity-100 focus:opacity-100 lg:flex"
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
          )}

          {/* Subtle Bottom Progress Footer (Hidden in Pure Mode) */}
          {!isPureMode && (
            <footer className="flex min-h-10 shrink-0 items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2 pb-[env(safe-area-inset-bottom)] text-xs text-[var(--ink-secondary)] sm:min-h-9 sm:px-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2.5 text-xs sm:h-7 sm:px-2"
                onClick={() => void adapterRef.current?.prev()}
              >
                <ChevronLeft className="size-4 sm:size-3.5" />
                <span>{t('prevPage')}</span>
              </Button>

              <span className="truncate px-2 tabular-nums">
                {chapterTitle || book.title} · {progressPercent}%
              </span>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 px-2.5 text-xs sm:h-7 sm:px-2"
                onClick={() => void adapterRef.current?.next()}
              >
                <span>{t('nextPage')}</span>
                <ChevronRight className="size-4 sm:size-3.5" />
              </Button>
            </footer>
          )}
        </main>

        {/* Desktop Right AI Co-Reading Studio Panel (3-Panel Mode) */}
        {showRightPanel && (
          <aside
            data-testid="reader-right-panel"
            className="hidden h-full w-80 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex xl:w-96"
          >
            <ReaderAiPanel
              book={book}
              currentProgressPct={progressPct}
              supabaseConfigured={supabaseConfigured}
              pendingExplain={pendingExplain}
              onExplainHandled={() => setPendingExplain(null)}
              onJumpToCitation={handleJumpToCitation}
            />
          </aside>
        )}
      </div>

      {/* Floating Selection Popover */}
      <SelectionPopover
        selection={selection}
        tags={tags}
        isSaving={isSavingHighlight}
        onCreateHighlight={handleCreateHighlight}
        onQuickAiAction={handleQuickAiAction}
        onDismiss={() => {
          setSelection(null);
          adapterRef.current?.clearSelection();
        }}
      />

      {/* Mobile / Tablet Swipeable Bottom Sheet (< 1024px) */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/40 lg:hidden"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-label={t('mobileSheetTitle')}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              touchStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              const startY = touchStartYRef.current;
              const endY = e.changedTouches[0]?.clientY ?? null;
              if (startY !== null && endY !== null && endY - startY > 60) {
                setMobileSheetOpen(false);
              }
              touchStartYRef.current = null;
            }}
            className="mx-auto flex h-[76dvh] w-full max-w-2xl flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:border-x"
          >
            {/* Drag Handle & Header */}
            <div className="flex touch-none flex-col items-center border-b border-[var(--border-subtle)] px-4 pt-2.5 pb-3">
              <div className="mb-2 h-1.5 w-10 rounded-full bg-[var(--border-subtle)]" />
              <div className="flex w-full items-center justify-between">
                <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-elevated)] p-0.5">
                  {(['ai', 'notes', 'toc'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setMobileSheetTab(tab)}
                      className={cn(
                        'cursor-pointer rounded-md px-3 py-1 text-xs font-medium',
                        mobileSheetTab === tab
                          ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                          : 'text-[var(--ink-secondary)]'
                      )}
                    >
                      {tab === 'ai'
                        ? t('aiTab')
                        : tab === 'notes'
                          ? t('notesTab')
                          : t('tocTab')}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close"
                  className="cursor-pointer rounded-md p-1 text-[var(--ink-secondary)]"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto">
              {mobileSheetTab === 'ai' ? (
                <ReaderAiPanel
                  book={book}
                  currentProgressPct={progressPct}
                  supabaseConfigured={supabaseConfigured}
                  pendingExplain={pendingExplain}
                  onExplainHandled={() => setPendingExplain(null)}
                  onJumpToCitation={handleJumpToCitation}
                />
              ) : (
                <ReaderTocPanel
                  toc={toc}
                  highlights={highlights}
                  tags={tags}
                  activeTab={mobileSheetTab}
                  onTabChange={(tab) => setMobileSheetTab(tab)}
                  onSelectToc={handleSelectToc}
                  onSelectHighlight={handleSelectHighlight}
                  onDeleteHighlight={handleDeleteHighlight}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
