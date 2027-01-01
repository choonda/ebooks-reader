'use client';

import * as React from 'react';
import { Flame } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { formatDurationLabel } from '@/components/stats/ReadingMetricsCards';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { ReadingHeatmapDay } from '@/types/domain';

interface ReadingHeatmapProps {
  heatmap: ReadingHeatmapDay[];
}

function intensityLevel(seconds: number): 0 | 1 | 2 | 3 | 4 {
  const mins = seconds / 60;
  if (mins <= 0) return 0;
  if (mins < 15) return 1;
  if (mins < 45) return 2;
  if (mins < 90) return 3;
  return 4;
}

const LEVEL_CLASS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--bg-surface)] border-[var(--border-subtle)]/70',
  1: 'bg-[#F59E0B]/25 border-[#D97706]/30',
  2: 'bg-[#D97706]/45 border-[#D97706]/45',
  3: 'bg-[#B4532A]/75 border-[#B4532A]/75',
  4: 'bg-[var(--accent-primary)] border-[var(--accent-primary)]',
};

export function ReadingHeatmap({ heatmap }: ReadingHeatmapProps) {
  const t = useTranslations('stats');
  const [selectedDay, setSelectedDay] = React.useState<ReadingHeatmapDay | null>(null);

  const activeDays = React.useMemo(
    () => heatmap.filter((d) => d.seconds > 0).length,
    [heatmap]
  );

  // Organize 365 days into 7-row week columns aligned by weekday (Sun=0..Sat=6)
  const weeks = React.useMemo(() => {
    if (heatmap.length === 0) return [];
    const firstDate = new Date(`${heatmap[0].date}T00:00:00Z`);
    const leadingBlanks = firstDate.getUTCDay();

    const padded: Array<ReadingHeatmapDay | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...heatmap,
    ];

    const columns: Array<Array<ReadingHeatmapDay | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      const col = padded.slice(i, i + 7);
      while (col.length < 7) col.push(null);
      columns.push(col);
    }
    return columns;
  }, [heatmap]);

  const activeTooltipText = selectedDay
    ? t('heatmapTooltip', {
        date: selectedDay.date,
        duration: formatDurationLabel(selectedDay.seconds, t),
      })
    : null;

  return (
    <Card className="min-w-0 overflow-hidden">
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Flame className="size-4 shrink-0 text-[var(--accent-primary)]" />
            <span>{t('heatmapTitle')}</span>
          </CardTitle>
          <CardDescription>{t('heatmapSubtitle')}</CardDescription>
        </div>

        <Badge variant="secondary" className="w-fit shrink-0">
          {t('heatmapActiveDays', { days: activeDays })}
        </Badge>
      </CardHeader>

      <CardContent className="min-w-0 space-y-4">
        <div className="w-full max-w-full overflow-x-auto pb-2">
          <div
            role="grid"
            aria-label={t('heatmapTitle')}
            className="inline-flex gap-1"
          >
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1">
                {week.map((day, dIdx) => {
                  if (!day) {
                    return <div key={`empty-${wIdx}-${dIdx}`} className="size-3" />;
                  }
                  const level = intensityLevel(day.seconds);
                  const tooltip = t('heatmapTooltip', {
                    date: day.date,
                    duration: formatDurationLabel(day.seconds, t),
                  });

                  return (
                    <button
                      key={day.date}
                      type="button"
                      title={tooltip}
                      aria-label={tooltip}
                      onMouseEnter={() => setSelectedDay(day)}
                      onFocus={() => setSelectedDay(day)}
                      onClick={() => setSelectedDay(day)}
                      className={cn(
                        'size-3 cursor-pointer rounded-[3px] border transition-transform hover:scale-125 focus:scale-125 focus:outline-none',
                        LEVEL_CLASS[level],
                        selectedDay?.date === day.date &&
                          'ring-1 ring-[var(--ink-primary)]'
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Footer: Interactive Tooltip readout + Less/More Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-secondary)]">
          <span className="min-h-4 font-medium text-[var(--ink-primary)]">
            {activeTooltipText ?? ''}
          </span>

          <div className="flex items-center gap-1.5">
            <span>{t('heatmapLess')}</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={cn('inline-block size-3 rounded-[3px] border', LEVEL_CLASS[lvl])}
              />
            ))}
            <span>{t('heatmapMore')}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
