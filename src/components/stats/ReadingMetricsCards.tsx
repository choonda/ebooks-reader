'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BookCheck,
  BookOpen,
  CalendarDays,
  Clock,
  Highlighter,
  Timer,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ReadingStats } from '@/types/domain';

interface ReadingMetricsCardsProps {
  stats: ReadingStats;
}

export function formatDurationLabel(
  seconds: number,
  t: ReturnType<typeof useTranslations<'stats'>>
): string {
  const totalMins = Math.floor(Math.max(0, seconds) / 60);
  if (totalMins <= 0) {
    return t('unitZero');
  }
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0) {
    return t('unitHours', { hours, mins });
  }
  return t('unitMinutes', { mins });
}

export function ReadingMetricsCards({ stats }: ReadingMetricsCardsProps) {
  const t = useTranslations('stats');

  const kpis = [
    {
      key: 'today',
      label: t('kpiToday'),
      value: formatDurationLabel(stats.todaySeconds, t),
      sub: `${t('kpiMonth')}: ${formatDurationLabel(stats.monthSeconds, t)}`,
      icon: Clock,
    },
    {
      key: 'week',
      label: t('kpiWeek'),
      value: formatDurationLabel(stats.weekSeconds, t),
      sub: `${t('kpiTotal')}: ${formatDurationLabel(stats.totalSeconds, t)}`,
      icon: CalendarDays,
    },
    {
      key: 'finished',
      label: t('kpiFinished'),
      value: t('unitBooks', { count: stats.statusCounts.finished }),
      sub: `${t('readingLabel')}: ${stats.statusCounts.reading} · ${t('wantLabel')}: ${stats.statusCounts.want}`,
      icon: BookCheck,
    },
    {
      key: 'highlights',
      label: t('kpiHighlights'),
      value: t('unitHighlights', { count: stats.highlightCount }),
      sub: t('breakdownTitle'),
      icon: Highlighter,
    },
  ];

  const totalBooks =
    stats.statusCounts.want +
    stats.statusCounts.reading +
    stats.statusCounts.finished;

  const pct = (count: number) =>
    totalBooks > 0 ? Math.round((count / totalBooks) * 100) : 0;

  return (
    <div className="min-w-0 space-y-6">
      {/* 4 Summary KPI Cards */}
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {kpis.map(({ key, label, value, sub, icon: Icon }) => (
          <Card key={key} className="min-w-0 overflow-hidden">
            <CardContent className="p-3.5 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 truncate text-xs font-medium text-[var(--ink-secondary)]">
                  {label}
                </p>
                <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)] text-[var(--accent-primary)] sm:size-8">
                  <Icon className="size-3.5 sm:size-4" />
                </div>
              </div>
              <p className="mt-2.5 font-serif text-xl font-semibold tracking-tight tabular-nums text-[var(--ink-primary)] sm:mt-3 sm:text-2xl">
                {value}
              </p>
              <p className="mt-1 truncate text-[11px] text-[var(--ink-secondary)]">
                {sub}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Bookshelf Status Breakdown & Currently Reading */}
      <div className="grid min-w-0 gap-4 sm:gap-6 lg:grid-cols-2">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Timer className="size-4 shrink-0 text-[var(--accent-primary)]" />
              <span>{t('breakdownTitle')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
              {totalBooks > 0 && (
                <>
                  <div
                    className="h-full bg-[#D97706]/55 transition-all"
                    style={{ width: `${pct(stats.statusCounts.want)}%` }}
                  />
                  <div
                    className="h-full bg-[var(--accent-primary)] transition-all"
                    style={{ width: `${pct(stats.statusCounts.reading)}%` }}
                  />
                  <div
                    className="h-full bg-[#65A30D] transition-all"
                    style={{ width: `${pct(stats.statusCounts.finished)}%` }}
                  />
                </>
              )}
            </div>

            <div className="grid min-w-0 grid-cols-3 gap-2 text-center">
              <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3">
                <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                  {t('wantLabel')}
                </p>
                <p className="mt-1 font-serif text-xl font-semibold tabular-nums text-[var(--ink-primary)]">
                  {stats.statusCounts.want}
                </p>
              </div>
              <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3">
                <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                  {t('readingLabel')}
                </p>
                <p className="mt-1 font-serif text-xl font-semibold tabular-nums text-[var(--accent-primary)]">
                  {stats.statusCounts.reading}
                </p>
              </div>
              <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3">
                <p className="truncate text-[11px] text-[var(--ink-secondary)]">
                  {t('finishedLabel')}
                </p>
                <p className="mt-1 font-serif text-xl font-semibold tabular-nums text-[#65A30D]">
                  {stats.statusCounts.finished}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <BookOpen className="size-4 shrink-0 text-[var(--accent-primary)]" />
              <span>{t('activeBooksTitle')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!stats.activeBooks || stats.activeBooks.length === 0 ? (
              <p className="py-6 text-center text-xs leading-relaxed text-[var(--ink-secondary)]">
                {t('activeBooksEmpty')}
              </p>
            ) : (
              <div className="min-w-0 space-y-3">
                {stats.activeBooks.map((book) => {
                  const p = Math.round(Math.min(1, Math.max(0, book.progressPct)) * 100);
                  return (
                    <div
                      key={book.id}
                      className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 sm:gap-3 sm:px-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <p className="min-w-0 truncate font-serif text-sm font-semibold text-[var(--ink-primary)]">
                            {book.title}
                          </p>
                          <Badge variant="outline" className="shrink-0 px-1.5 text-[10px] uppercase">
                            {book.format}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                            <div
                              className="h-full rounded-full bg-[var(--accent-primary)]"
                              style={{ width: `${p}%` }}
                            />
                          </div>
                          <span className="shrink-0 text-[11px] tabular-nums text-[var(--ink-secondary)]">
                            {p}%
                          </span>
                        </div>
                      </div>

                      <Button asChild size="sm" variant="outline" className="h-7 shrink-0 px-2.5 text-xs">
                        <Link href={`/read/${book.id}`}>{t('continueReading')}</Link>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
