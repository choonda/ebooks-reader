import type {
  ActiveBookStat,
  BookFormat,
  BookStatus,
  ReadingHeatmapDay,
  ReadingStats,
} from '@/types/domain';

export interface SessionDurationRow {
  session_date: string;
  duration_seconds: number;
}

export interface BookStatRow {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  progress_pct: number;
  format: BookFormat;
  last_read_at: string | null;
}

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure aggregation helper computing KPI totals, bookshelf status breakdown,
 * active reading cards, and a full 365-day chronological heatmap array.
 */
export function aggregateReadingStats(params: {
  sessions: SessionDurationRow[];
  books: BookStatRow[];
  highlightCount: number;
  referenceDate?: Date;
}): ReadingStats {
  const ref = params.referenceDate ? new Date(params.referenceDate) : new Date();
  // Anchor to UTC midnight of referenceDate for deterministic 365-day windowing
  const todayUtc = new Date(
    Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate())
  );
  const todayStr = formatUtcDate(todayUtc);

  const weekStart = new Date(todayUtc);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const weekStartStr = formatUtcDate(weekStart);

  const monthStart = new Date(todayUtc);
  monthStart.setUTCDate(monthStart.getUTCDate() - 29);
  const monthStartStr = formatUtcDate(monthStart);

  const secondsByDate = new Map<string, number>();
  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let totalSeconds = 0;

  for (const row of params.sessions) {
    const secs = Math.max(0, Math.floor(Number(row.duration_seconds ?? 0)));
    const dateKey = String(row.session_date).slice(0, 10);
    if (!dateKey) continue;

    totalSeconds += secs;
    secondsByDate.set(dateKey, (secondsByDate.get(dateKey) ?? 0) + secs);

    if (dateKey === todayStr) {
      todaySeconds += secs;
    }
    if (dateKey >= weekStartStr && dateKey <= todayStr) {
      weekSeconds += secs;
    }
    if (dateKey >= monthStartStr && dateKey <= todayStr) {
      monthSeconds += secs;
    }
  }

  // Build exact 365-day chronological heatmap (364 days ago -> today inclusive)
  const heatmap: ReadingHeatmapDay[] = [];
  for (let offset = 364; offset >= 0; offset--) {
    const cursor = new Date(todayUtc);
    cursor.setUTCDate(cursor.getUTCDate() - offset);
    const key = formatUtcDate(cursor);
    heatmap.push({
      date: key,
      seconds: secondsByDate.get(key) ?? 0,
    });
  }

  const statusCounts = { want: 0, reading: 0, finished: 0 };
  for (const b of params.books) {
    if (b.status === 'want') statusCounts.want += 1;
    else if (b.status === 'reading') statusCounts.reading += 1;
    else if (b.status === 'finished') statusCounts.finished += 1;
  }

  const activeBooks: ActiveBookStat[] = params.books
    .filter((b) => b.status === 'reading')
    .sort((a, b) => {
      const aTime = a.last_read_at ? new Date(a.last_read_at).getTime() : 0;
      const bTime = b.last_read_at ? new Date(b.last_read_at).getTime() : 0;
      return bTime - aTime;
    })
    .slice(0, 6)
    .map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      progressPct: Number(b.progress_pct ?? 0),
      format: b.format,
    }));

  return {
    todaySeconds,
    weekSeconds,
    monthSeconds,
    totalSeconds,
    statusCounts,
    highlightCount: params.highlightCount,
    activeBooks,
    heatmap,
  };
}
