import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { readingHeartbeatSchema } from '@/lib/api/schemas';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = readingHeartbeatSchema.parse(rawBody);

    // Primary path: atomic PostgreSQL RPC upsert (0002_reading_session_heartbeat_rpc.sql)
    const { data: rpcDuration, error: rpcError } = await supabase.rpc(
      'increment_reading_session',
      {
        p_book_id: input.bookId,
        p_session_date: input.sessionDate,
        p_delta_seconds: input.deltaSeconds,
      }
    );

    if (!rpcError && typeof rpcDuration === 'number') {
      return NextResponse.json(
        { durationSeconds: rpcDuration },
        { status: 200 }
      );
    }

    // Graceful fallback when migration 0002 has not been applied yet
    const { data: existing, error: selectError } = await supabase
      .from('reading_sessions')
      .select('duration_seconds')
      .eq('user_id', user.id)
      .eq('book_id', input.bookId)
      .eq('session_date', input.sessionDate)
      .maybeSingle<{ duration_seconds: number }>();

    if (selectError) {
      throw new AppError('INTERNAL_ERROR', selectError.message, 500);
    }

    const nextDuration = Number(existing?.duration_seconds ?? 0) + input.deltaSeconds;
    const { data: upserted, error: upsertError } = await supabase
      .from('reading_sessions')
      .upsert(
        {
          user_id: user.id,
          book_id: input.bookId,
          session_date: input.sessionDate,
          duration_seconds: nextDuration,
        },
        { onConflict: 'user_id,book_id,session_date' }
      )
      .select('duration_seconds')
      .single<{ duration_seconds: number }>();

    if (upsertError || !upserted) {
      throw new AppError(
        'INTERNAL_ERROR',
        upsertError?.message ?? 'Failed to record reading heartbeat.',
        500
      );
    }

    return NextResponse.json(
      { durationSeconds: Number(upserted.duration_seconds) },
      { status: 200 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
