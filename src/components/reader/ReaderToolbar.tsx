'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Columns2,
  Columns3,
  Eye,
  Maximize2,
  Minus,
  PanelBottomOpen,
  Plus,
  Sparkles,
  Type,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { BookFormat, LayoutMode, ThemeMode, ThemePrefs } from '@/types/domain';

interface ReaderToolbarProps {
  bookTitle: string;
  bookFormat: BookFormat;
  chapterTitle: string;
  progressPct: number;
  themePrefs: ThemePrefs;
  flowMode: 'paginated' | 'scrolled';
  onUpdateThemePrefs: (patch: Partial<ThemePrefs>) => void;
  onChangeFlowMode: (mode: 'paginated' | 'scrolled') => void;
  onOpenMobileSheet: (tab: 'toc' | 'notes' | 'ai') => void;
}

export function ReaderToolbar({
  bookTitle,
  bookFormat,
  chapterTitle,
  progressPct,
  themePrefs,
  flowMode,
  onUpdateThemePrefs,
  onChangeFlowMode,
  onOpenMobileSheet,
}: ReaderToolbarProps) {
  const t = useTranslations('reader');
  const tTheme = useTranslations('theme');
  const [showAppearance, setShowAppearance] = React.useState(false);

  const progressPercent = Math.round(Math.min(1, Math.max(0, progressPct)) * 100);

  return (
    <header className="relative z-30 flex h-13 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 backdrop-blur-md sm:px-4">
      {/* Left: Back + Title + Chapter */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Button asChild variant="ghost" size="sm" className="shrink-0 px-2">
          <Link href="/library">
            <ArrowLeft className="size-4" />
            <span className="hidden sm:inline">{t('backToLibrary')}</span>
          </Link>
        </Button>

        <div className="min-w-0">
          <p className="truncate font-serif text-sm font-semibold text-[var(--ink-primary)] sm:text-base">
            {bookTitle}
          </p>
          <p className="truncate text-[11px] text-[var(--ink-secondary)]">
            {chapterTitle ? `${chapterTitle} · ` : ''}
            {progressPercent}%
          </p>
        </div>
      </div>

      {/* Right: Controls */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Typography & Theme Popover Trigger */}
        <div className="relative">
          <Button
            type="button"
            variant={showAppearance ? 'secondary' : 'ghost'}
            size="sm"
            aria-label={t('typography')}
            onClick={() => setShowAppearance((prev) => !prev)}
            className="px-2.5"
          >
            <Type className="size-4" />
            <span className="hidden md:inline">Aa</span>
          </Button>

          {showAppearance && (
            <div
              role="dialog"
              aria-label={t('typography')}
              className="absolute top-11 right-0 z-50 w-72 space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 text-xs shadow-xl"
            >
              {/* Theme Swatches */}
              <div className="space-y-1.5">
                <p className="font-medium text-[var(--ink-secondary)]">
                  {tTheme('label')}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['light', 'sepia', 'dark'] as ThemeMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateThemePrefs({ theme: mode })}
                      className={cn(
                        'cursor-pointer rounded-lg border px-2 py-2 text-center font-medium transition-colors',
                        themePrefs.theme === mode
                          ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]'
                      )}
                    >
                      {tTheme(mode)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font Family (EPUB) */}
              {bookFormat === 'epub' && (
                <>
                  <div className="space-y-1.5">
                    <p className="font-medium text-[var(--ink-secondary)]">
                      {t('fontFamily')}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateThemePrefs({ fontFamily: 'serif' })}
                        className={cn(
                          'cursor-pointer rounded-lg border px-2 py-1.5 font-serif transition-colors',
                          themePrefs.fontFamily === 'serif'
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--ink-primary)]'
                        )}
                      >
                        {t('fontSerif')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateThemePrefs({ fontFamily: 'sans' })}
                        className={cn(
                          'cursor-pointer rounded-lg border px-2 py-1.5 font-sans transition-colors',
                          themePrefs.fontFamily === 'sans'
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--ink-primary)]'
                        )}
                      >
                        {t('fontSans')}
                      </button>
                    </div>
                  </div>

                  {/* Font Size */}
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {t('fontSize')}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={() =>
                          onUpdateThemePrefs({
                            fontSize: Math.max(12, themePrefs.fontSize - 1),
                          })
                        }
                      >
                        <Minus className="size-3" />
                      </Button>
                      <span className="w-9 text-center tabular-nums font-medium">
                        {themePrefs.fontSize}px
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        className="size-7"
                        onClick={() =>
                          onUpdateThemePrefs({
                            fontSize: Math.min(32, themePrefs.fontSize + 1),
                          })
                        }
                      >
                        <Plus className="size-3" />
                      </Button>
                    </div>
                  </div>

                  {/* Line Height */}
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[var(--ink-secondary)]">
                      {t('lineHeight')}
                    </span>
                    <div className="flex items-center gap-1">
                      {[1.5, 1.75, 2.0].map((lh) => (
                        <button
                          key={lh}
                          type="button"
                          onClick={() => onUpdateThemePrefs({ lineHeight: lh })}
                          className={cn(
                            'cursor-pointer rounded-md border px-2 py-1 tabular-nums',
                            Math.abs(themePrefs.lineHeight - lh) < 0.05
                              ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                          )}
                        >
                          {lh}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Flow Mode */}
                  <div className="space-y-1.5">
                    <p className="font-medium text-[var(--ink-secondary)]">
                      {t('flowMode')}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['paginated', 'scrolled'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onChangeFlowMode(mode)}
                          className={cn(
                            'cursor-pointer rounded-lg border px-2 py-1.5 font-medium transition-colors',
                            flowMode === mode
                              ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] text-[var(--accent-primary)]'
                              : 'border-[var(--border-subtle)] text-[var(--ink-primary)]'
                          )}
                        >
                          {mode === 'paginated' ? t('flowPaginated') : t('flowScrolled')}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* PDF Paper Tinting Toggle inside appearance popover */}
              {bookFormat === 'pdf' && (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {themePrefs.pdfTintEnabled ? t('pdfTintOn') : t('pdfTintOff')}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={themePrefs.pdfTintEnabled ? 'default' : 'outline'}
                    onClick={() =>
                      onUpdateThemePrefs({
                        pdfTintEnabled: !themePrefs.pdfTintEnabled,
                      })
                    }
                  >
                    {themePrefs.pdfTintEnabled ? 'ON' : 'OFF'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Dedicated Quick PDF Tint Button */}
        {bookFormat === 'pdf' && (
          <Button
            type="button"
            size="sm"
            variant={themePrefs.pdfTintEnabled ? 'secondary' : 'outline'}
            onClick={() =>
              onUpdateThemePrefs({ pdfTintEnabled: !themePrefs.pdfTintEnabled })
            }
            title={themePrefs.pdfTintEnabled ? t('pdfTintOn') : t('pdfTintOff')}
            className="hidden sm:inline-flex"
          >
            <Eye className="size-3.5 text-[var(--accent-primary)]" />
            <span>{t('pdfTint')}</span>
          </Button>
        )}

        {/* Desktop Layout Mode Switcher (Pure / 2-Panel / 3-Panel) */}
        <div
          role="group"
          aria-label="Layout mode"
          className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 lg:inline-flex"
        >
          {(
            [
              { mode: 'pure', label: t('layoutPure'), icon: Maximize2 },
              { mode: 'two-panel', label: t('layoutTwoPanel'), icon: Columns2 },
              { mode: 'three-panel', label: t('layoutThreePanel'), icon: Columns3 },
            ] as Array<{
              mode: LayoutMode;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map(({ mode, label, icon: Icon }) => (
            <button
              key={mode}
              type="button"
              onClick={() => onUpdateThemePrefs({ layoutMode: mode })}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors',
                themePrefs.layoutMode === mode
                  ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Mobile Bottom Sheet Triggers (< 1024px) */}
        <div className="flex items-center gap-1 lg:hidden">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t('tocTab')}
            onClick={() => onOpenMobileSheet('toc')}
            className="size-8"
          >
            <PanelBottomOpen className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label={t('aiTab')}
            onClick={() => onOpenMobileSheet('ai')}
            className="size-8"
          >
            <Sparkles className="size-4 text-[var(--accent-primary)]" />
          </Button>
        </div>

        <LocaleToggle className="hidden sm:inline-flex" />
      </div>
    </header>
  );
}
