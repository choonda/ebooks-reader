-- ============================================================================
-- ebooks-reader — Milestone 4 Migration: Atomic Reading Session Heartbeat RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.increment_reading_session(
  p_book_id uuid,
  p_session_date date,
  p_delta_seconds integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_duration integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_delta_seconds < 1 OR p_delta_seconds > 120 THEN
    RAISE EXCEPTION 'delta_seconds must be between 1 and 120';
  END IF;

  INSERT INTO public.reading_sessions (
    user_id,
    book_id,
    session_date,
    duration_seconds
  )
  VALUES (
    v_user_id,
    p_book_id,
    p_session_date,
    p_delta_seconds
  )
  ON CONFLICT (user_id, book_id, session_date)
  DO UPDATE SET
    duration_seconds = public.reading_sessions.duration_seconds + EXCLUDED.duration_seconds,
    updated_at = now()
  RETURNING duration_seconds INTO v_duration;

  RETURN v_duration;
END;
$$;
