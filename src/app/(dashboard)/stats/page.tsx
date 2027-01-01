import { getTranslations } from 'next-intl/server';
import { ReadingHeatmap } from '@/components/stats/ReadingHeatmap';
import { ReadingMetricsCards } from '@/components/stats/ReadingMetricsCards';
import { isSupabaseConfigured } from '@/lib/env';
import {
  aggregateReadingStats,
  type BookStatRow,
  type SessionDurationRow,
} from '@/lib/stats/aggregate';
import { createClient } from '@/lib/supabase/server';

export default async function StatsPage() {
  const t = await getTranslations('stats');
  const supabaseConfigured = isSupabaseConfigured();

  let sessions: SessionDurationRow[] = [];
  let books: BookStatRow[] = [];
  let highlightCount = 0;

  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const [{ data: sessionRows }, { data: bookRows }, { count }] =
          await Promise.all([
            supabase
              .from('reading_sessions')
              .select('session_date, duration_seconds'),
            supabase
              .from('books')
              .select('id, title, author, status, progress_pct, format, last_read_at'),
            supabase
              .from('highlights')
              .select('id', { count: 'exact', head: true }),
          ]);

        sessions = (sessionRows ?? []) as SessionDurationRow[];
        books = (bookRows ?? []) as BookStatRow[];
        highlightCount = count ?? 0;
      }
    } catch {
      sessions = [];
      books = [];
      highlightCount = 0;
    }
  }

  const stats = aggregateReadingStats({
    sessions,
    books,
    highlightCount,
  });

  return (
    <div className="min-w-0 space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t('title')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
          {t('subtitle')}
        </p>
      </div>

      <ReadingMetricsCards stats={stats} />
      <ReadingHeatmap heatmap={stats.heatmap} />

      {!supabaseConfigured && (
        <p className="text-xs text-[var(--ink-secondary)]">
          {t('unconfiguredHint')}
        </p>
      )}
    </div>
  );
}
