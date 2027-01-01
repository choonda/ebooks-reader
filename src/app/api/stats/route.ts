import { NextResponse } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import {
  aggregateReadingStats,
  type BookStatRow,
  type SessionDurationRow,
} from '@/lib/stats/aggregate';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { supabase } = await requireAuthenticatedContext();

    const [
      { data: sessionRows, error: sessionsError },
      { data: bookRows, error: booksError },
      { count: highlightCount, error: highlightsError },
    ] = await Promise.all([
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

    if (sessionsError) {
      throw new AppError('INTERNAL_ERROR', sessionsError.message, 500);
    }
    if (booksError) {
      throw new AppError('INTERNAL_ERROR', booksError.message, 500);
    }
    if (highlightsError) {
      throw new AppError('INTERNAL_ERROR', highlightsError.message, 500);
    }

    const stats = aggregateReadingStats({
      sessions: (sessionRows ?? []) as SessionDurationRow[],
      books: (bookRows ?? []) as BookStatRow[],
      highlightCount: highlightCount ?? 0,
    });

    return NextResponse.json(stats, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
