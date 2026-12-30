-- ============================================================================
-- ebooks-reader — Initial Database Schema (Milestone 0)
-- Engine: Supabase PostgreSQL 15+ with pgvector and pgcrypto
-- Security Model: RLS-First Multi-Tenant Isolation (ADR-0001)
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. Updated-at helper trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 3. Core Tables (9 Tables)
-- ============================================================================

-- 3.1 user_settings
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  locale text NOT NULL DEFAULT 'zh' CHECK (locale IN ('zh', 'en')),
  theme_prefs jsonb NOT NULL DEFAULT '{"theme":"light","fontFamily":"serif","fontSize":18,"lineHeight":1.75,"pdfTintEnabled":true,"layoutMode":"two-panel"}'::jsonb,
  ai_provider text NOT NULL DEFAULT 'gemini' CHECK (ai_provider IN ('gemini', 'openai', 'deepseek', 'openrouter')),
  ai_model text NOT NULL DEFAULT 'gemini-2.5-flash',
  custom_base_url text NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.2 books
CREATE TABLE IF NOT EXISTS public.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  author text NOT NULL DEFAULT 'Unknown',
  description text NULL,
  cover_path text NULL,
  format text NOT NULL CHECK (format IN ('epub', 'pdf')),
  source_type text NOT NULL DEFAULT 'upload' CHECK (source_type IN ('upload', 'gutendex', 'opds')),
  source_external_id text NULL,
  storage_path text NOT NULL,
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  status text NOT NULL DEFAULT 'want' CHECK (status IN ('want', 'reading', 'finished')),
  progress_pct real NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 1),
  last_locator jsonb NULL,
  index_status text NOT NULL DEFAULT 'none' CHECK (index_status IN ('none', 'indexing', 'ready', 'failed')),
  index_progress integer NOT NULL DEFAULT 0 CHECK (index_progress >= 0 AND index_progress <= 100),
  total_chunks integer NOT NULL DEFAULT 0 CHECK (total_chunks >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_books_user_status
  ON public.books (user_id, status, last_read_at DESC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_books_user_index_status
  ON public.books (user_id, index_status);

DROP TRIGGER IF EXISTS trg_books_updated_at ON public.books;
CREATE TRIGGER trg_books_updated_at
  BEFORE UPDATE ON public.books
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.3 book_chunks
CREATE TABLE IF NOT EXISTS public.book_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  chunk_index integer NOT NULL CHECK (chunk_index >= 0),
  chapter_title text NOT NULL DEFAULT '',
  content text NOT NULL,
  progress_pct real NOT NULL CHECK (progress_pct >= 0 AND progress_pct <= 1),
  locator jsonb NOT NULL,
  embedding vector(768) NOT NULL,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(chapter_title, '') || ' ' || content)
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (book_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_book_chunks_spoiler
  ON public.book_chunks (book_id, progress_pct);

CREATE INDEX IF NOT EXISTS idx_book_chunks_fts
  ON public.book_chunks USING GIN (fts);

CREATE INDEX IF NOT EXISTS idx_book_chunks_embedding
  ON public.book_chunks USING hnsw (embedding vector_cosine_ops);

-- 3.4 highlights
CREATE TABLE IF NOT EXISTS public.highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  color text NOT NULL DEFAULT 'amber' CHECK (color IN ('amber', 'sage', 'sky', 'rose')),
  quote_text text NOT NULL,
  note_text text NOT NULL DEFAULT '',
  chapter_title text NOT NULL DEFAULT '',
  locator jsonb NOT NULL,
  progress_pct real NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 1),
  embedding vector(768) NULL,
  fts tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', quote_text || ' ' || note_text)
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_highlights_user_book
  ON public.highlights (user_id, book_id, progress_pct);

CREATE INDEX IF NOT EXISTS idx_highlights_fts
  ON public.highlights USING GIN (fts);

CREATE INDEX IF NOT EXISTS idx_highlights_embedding
  ON public.highlights USING hnsw (embedding vector_cosine_ops);

DROP TRIGGER IF EXISTS trg_highlights_updated_at ON public.highlights;
CREATE TRIGGER trg_highlights_updated_at
  BEFORE UPDATE ON public.highlights
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.5 tags
CREATE TABLE IF NOT EXISTS public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL DEFAULT 'stone',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

-- 3.6 highlight_tags
CREATE TABLE IF NOT EXISTS public.highlight_tags (
  highlight_id uuid NOT NULL REFERENCES public.highlights(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (highlight_id, tag_id)
);

-- 3.7 ai_conversations
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('book', 'library')),
  book_id uuid NULL REFERENCES public.books(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope = 'book' AND book_id IS NOT NULL) OR (scope = 'library' AND book_id IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_ai_conversations_user_scope
  ON public.ai_conversations (user_id, scope, book_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_conversations_updated_at ON public.ai_conversations;
CREATE TRIGGER trg_ai_conversations_updated_at
  BEFORE UPDATE ON public.ai_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3.8 ai_messages
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_conv
  ON public.ai_messages (conversation_id, created_at ASC);

-- 3.9 reading_sessions
CREATE TABLE IF NOT EXISTS public.reading_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_id, session_date)
);

CREATE INDEX IF NOT EXISTS idx_reading_sessions_heatmap
  ON public.reading_sessions (user_id, session_date DESC);

DROP TRIGGER IF EXISTS trg_reading_sessions_updated_at ON public.reading_sessions;
CREATE TRIGGER trg_reading_sessions_updated_at
  BEFORE UPDATE ON public.reading_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. Universal Row-Level Security (RLS) Policies
-- ============================================================================

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.book_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reading_sessions ENABLE ROW LEVEL SECURITY;

-- user_settings
CREATE POLICY "user_settings_select_own" ON public.user_settings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "user_settings_insert_own" ON public.user_settings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_settings_update_own" ON public.user_settings
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_settings_delete_own" ON public.user_settings
  FOR DELETE USING (auth.uid() = user_id);

-- books
CREATE POLICY "books_select_own" ON public.books
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "books_insert_own" ON public.books
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "books_update_own" ON public.books
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "books_delete_own" ON public.books
  FOR DELETE USING (auth.uid() = user_id);

-- book_chunks (enforces parent book ownership)
CREATE POLICY "book_chunks_select_own" ON public.book_chunks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "book_chunks_insert_own" ON public.book_chunks
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "book_chunks_update_own" ON public.book_chunks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "book_chunks_delete_own" ON public.book_chunks
  FOR DELETE USING (auth.uid() = user_id);

-- highlights (enforces parent book ownership)
CREATE POLICY "highlights_select_own" ON public.highlights
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "highlights_insert_own" ON public.highlights
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "highlights_update_own" ON public.highlights
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "highlights_delete_own" ON public.highlights
  FOR DELETE USING (auth.uid() = user_id);

-- tags
CREATE POLICY "tags_select_own" ON public.tags
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "tags_insert_own" ON public.tags
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tags_update_own" ON public.tags
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tags_delete_own" ON public.tags
  FOR DELETE USING (auth.uid() = user_id);

-- highlight_tags (enforces parent highlight + tag ownership)
CREATE POLICY "highlight_tags_select_own" ON public.highlight_tags
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "highlight_tags_insert_own" ON public.highlight_tags
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.highlights h
      WHERE h.id = highlight_id AND h.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.tags t
      WHERE t.id = tag_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY "highlight_tags_update_own" ON public.highlight_tags
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.highlights h
      WHERE h.id = highlight_id AND h.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.tags t
      WHERE t.id = tag_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY "highlight_tags_delete_own" ON public.highlight_tags
  FOR DELETE USING (auth.uid() = user_id);

-- ai_conversations (enforces parent book ownership when scoped to a book)
CREATE POLICY "ai_conversations_select_own" ON public.ai_conversations
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "ai_conversations_insert_own" ON public.ai_conversations
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND (
      book_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.books b
        WHERE b.id = book_id AND b.user_id = auth.uid()
      )
    )
  );
CREATE POLICY "ai_conversations_update_own" ON public.ai_conversations
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND (
      book_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.books b
        WHERE b.id = book_id AND b.user_id = auth.uid()
      )
    )
  );
CREATE POLICY "ai_conversations_delete_own" ON public.ai_conversations
  FOR DELETE USING (auth.uid() = user_id);

-- ai_messages (enforces parent conversation ownership)
CREATE POLICY "ai_messages_select_own" ON public.ai_messages
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "ai_messages_insert_own" ON public.ai_messages
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "ai_messages_update_own" ON public.ai_messages
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.ai_conversations c
      WHERE c.id = conversation_id AND c.user_id = auth.uid()
    )
  );
CREATE POLICY "ai_messages_delete_own" ON public.ai_messages
  FOR DELETE USING (auth.uid() = user_id);

-- reading_sessions (enforces parent book ownership)
CREATE POLICY "reading_sessions_select_own" ON public.reading_sessions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "reading_sessions_insert_own" ON public.reading_sessions
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "reading_sessions_update_own" ON public.reading_sessions
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.books b
      WHERE b.id = book_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "reading_sessions_delete_own" ON public.reading_sessions
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================================================
-- 5. Private Supabase Storage Bucket (`books`) & Policies
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'books',
  'books',
  false,
  104857600,
  ARRAY[
    'application/epub+zip',
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "books_storage_select_own" ON storage.objects;
CREATE POLICY "books_storage_select_own" ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'books'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "books_storage_insert_own" ON storage.objects;
CREATE POLICY "books_storage_insert_own" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'books'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "books_storage_update_own" ON storage.objects;
CREATE POLICY "books_storage_update_own" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'books'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'books'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "books_storage_delete_own" ON storage.objects;
CREATE POLICY "books_storage_delete_own" ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'books'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 6. SECURITY INVOKER RPC Functions (pgvector + FTS)
-- ============================================================================

-- 6.1 Single-book similarity search with database-enforced spoiler-free cap
CREATE OR REPLACE FUNCTION public.match_book_chunks(
  query_embedding vector(768),
  match_count integer,
  p_book_id uuid,
  p_max_progress real DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  book_id uuid,
  book_title text,
  chapter_title text,
  content text,
  progress_pct real,
  locator jsonb,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  SELECT
    bc.id,
    bc.book_id,
    b.title AS book_title,
    bc.chapter_title,
    bc.content,
    bc.progress_pct,
    bc.locator,
    (1 - (bc.embedding <=> query_embedding))::double precision AS similarity
  FROM public.book_chunks bc
  INNER JOIN public.books b ON b.id = bc.book_id
  WHERE bc.book_id = p_book_id
    AND (p_max_progress IS NULL OR bc.progress_pct <= p_max_progress)
  ORDER BY bc.embedding <=> query_embedding ASC
  LIMIT GREATEST(1, LEAST(match_count, 50));
$$;

-- 6.2 Cross-library RAG search uniting indexed book chunks & embedded highlights
CREATE OR REPLACE FUNCTION public.match_library_knowledge(
  query_embedding vector(768),
  match_count integer
)
RETURNS TABLE (
  id uuid,
  source_type text,
  book_id uuid,
  book_title text,
  chapter_title text,
  content text,
  locator jsonb,
  similarity double precision
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH chunk_hits AS (
    SELECT
      bc.id,
      'chunk'::text AS source_type,
      bc.book_id,
      b.title AS book_title,
      bc.chapter_title,
      bc.content,
      bc.locator,
      (1 - (bc.embedding <=> query_embedding))::double precision AS similarity
    FROM public.book_chunks bc
    INNER JOIN public.books b ON b.id = bc.book_id
    WHERE b.index_status = 'ready'
    ORDER BY bc.embedding <=> query_embedding ASC
    LIMIT GREATEST(1, LEAST(match_count, 50))
  ),
  highlight_hits AS (
    SELECT
      h.id,
      'highlight'::text AS source_type,
      h.book_id,
      b.title AS book_title,
      h.chapter_title,
      CASE
        WHEN length(trim(h.note_text)) > 0 THEN h.quote_text || E'\n\nNote: ' || h.note_text
        ELSE h.quote_text
      END AS content,
      h.locator,
      (1 - (h.embedding <=> query_embedding))::double precision AS similarity
    FROM public.highlights h
    INNER JOIN public.books b ON b.id = h.book_id
    WHERE h.embedding IS NOT NULL
    ORDER BY h.embedding <=> query_embedding ASC
    LIMIT GREATEST(1, LEAST(match_count, 50))
  )
  SELECT *
  FROM (
    SELECT * FROM chunk_hits
    UNION ALL
    SELECT * FROM highlight_hits
  ) combined
  ORDER BY combined.similarity DESC
  LIMIT GREATEST(1, LEAST(match_count, 50));
$$;

-- 6.3 Cross-book full-text search with CJK-friendly ILIKE fallback
CREATE OR REPLACE FUNCTION public.search_library_fts(
  p_query text,
  p_limit integer DEFAULT 30,
  p_book_id uuid DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  source_type text,
  book_id uuid,
  book_title text,
  chapter_title text,
  snippet text,
  locator jsonb,
  rank real
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH q AS (
    SELECT
      trim(p_query) AS raw_q,
      websearch_to_tsquery('simple', trim(p_query)) AS tsq,
      '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS like_q
  ),
  chunk_matches AS (
    SELECT
      bc.id,
      'chunk'::text AS source_type,
      bc.book_id,
      b.title AS book_title,
      bc.chapter_title,
      left(bc.content, 280) AS snippet,
      bc.locator,
      (
        CASE WHEN bc.fts @@ q.tsq THEN ts_rank_cd(bc.fts, q.tsq) ELSE 0.0 END
        + CASE WHEN bc.content ILIKE q.like_q ESCAPE '\' OR bc.chapter_title ILIKE q.like_q ESCAPE '\' THEN 0.25 ELSE 0.0 END
      )::real AS rank
    FROM public.book_chunks bc
    INNER JOIN public.books b ON b.id = bc.book_id
    CROSS JOIN q
    WHERE length(q.raw_q) > 0
      AND (p_book_id IS NULL OR bc.book_id = p_book_id)
      AND (
        bc.fts @@ q.tsq
        OR bc.content ILIKE q.like_q ESCAPE '\'
        OR bc.chapter_title ILIKE q.like_q ESCAPE '\'
      )
  ),
  highlight_matches AS (
    SELECT
      h.id,
      'highlight'::text AS source_type,
      h.book_id,
      b.title AS book_title,
      h.chapter_title,
      left(
        CASE
          WHEN length(trim(h.note_text)) > 0 THEN h.quote_text || ' — ' || h.note_text
          ELSE h.quote_text
        END,
        280
      ) AS snippet,
      h.locator,
      (
        CASE WHEN h.fts @@ q.tsq THEN ts_rank_cd(h.fts, q.tsq) + 0.15 ELSE 0.0 END
        + CASE WHEN h.quote_text ILIKE q.like_q ESCAPE '\' OR h.note_text ILIKE q.like_q ESCAPE '\' THEN 0.35 ELSE 0.0 END
      )::real AS rank
    FROM public.highlights h
    INNER JOIN public.books b ON b.id = h.book_id
    CROSS JOIN q
    WHERE length(q.raw_q) > 0
      AND (p_book_id IS NULL OR h.book_id = p_book_id)
      AND (
        h.fts @@ q.tsq
        OR h.quote_text ILIKE q.like_q ESCAPE '\'
        OR h.note_text ILIKE q.like_q ESCAPE '\'
      )
  )
  SELECT *
  FROM (
    SELECT * FROM chunk_matches
    UNION ALL
    SELECT * FROM highlight_matches
  ) combined
  ORDER BY combined.rank DESC
  LIMIT GREATEST(1, LEAST(p_limit, 50));
$$;
