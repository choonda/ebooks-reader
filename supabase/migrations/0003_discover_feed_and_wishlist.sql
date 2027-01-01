-- ============================================================================
-- ebooks-reader — Discover Hub Overhaul (Milestone 6)
-- Adds 4 RLS-protected tables strictly separated from public.books:
--   1. discover_feed_sources (built-in preset toggles + custom RSS feeds)
--   2. discover_bookmarks    (independent news bookmarks)
--   3. discover_digests      (per-day/locale cached AI Daily Digest)
--   4. wishlist_items        (independent want-to-read book tracker)
-- ============================================================================

-- 1. discover_feed_sources
CREATE TABLE IF NOT EXISTS public.discover_feed_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  preset_key text NULL,
  name text NOT NULL,
  source_type text NOT NULL DEFAULT 'rss' CHECK (source_type IN ('hn', 'rss')),
  url text NOT NULL,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('zh', 'en')),
  category text NOT NULL DEFAULT 'tech',
  enabled boolean NOT NULL DEFAULT true,
  is_builtin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, url)
);

CREATE INDEX IF NOT EXISTS idx_discover_feed_sources_user
  ON public.discover_feed_sources (user_id, enabled, created_at ASC);

DROP TRIGGER IF EXISTS trg_discover_feed_sources_updated_at ON public.discover_feed_sources;
CREATE TRIGGER trg_discover_feed_sources_updated_at
  BEFORE UPDATE ON public.discover_feed_sources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. discover_bookmarks
CREATE TABLE IF NOT EXISTS public.discover_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url text NOT NULL,
  title text NOT NULL,
  summary text NULL,
  source_name text NOT NULL,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('zh', 'en')),
  discussion_url text NULL,
  published_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, url)
);

CREATE INDEX IF NOT EXISTS idx_discover_bookmarks_user
  ON public.discover_bookmarks (user_id, created_at DESC);

-- 3. discover_digests
CREATE TABLE IF NOT EXISTS public.discover_digests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  digest_date date NOT NULL,
  locale text NOT NULL CHECK (locale IN ('zh', 'en')),
  summary_markdown text NOT NULL,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_count integer NOT NULL DEFAULT 0 CHECK (source_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, digest_date, locale)
);

DROP TRIGGER IF EXISTS trg_discover_digests_updated_at ON public.discover_digests;
CREATE TRIGGER trg_discover_digests_updated_at
  BEFORE UPDATE ON public.discover_digests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. wishlist_items
CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  author text NOT NULL DEFAULT 'Unknown',
  description text NULL,
  cover_url text NULL,
  isbn text NULL,
  reason text NOT NULL DEFAULT '',
  tags text[] NOT NULL DEFAULT '{}'::text[],
  status text NOT NULL DEFAULT 'want' CHECK (status IN ('want', 'acquired')),
  source text NOT NULL DEFAULT 'ai' CHECK (source IN ('ai', 'manual')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_user_status
  ON public.wishlist_items (user_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_wishlist_items_updated_at ON public.wishlist_items;
CREATE TRIGGER trg_wishlist_items_updated_at
  BEFORE UPDATE ON public.wishlist_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- Universal Row-Level Security (RLS) Policies
-- ============================================================================

ALTER TABLE public.discover_feed_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discover_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discover_digests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;

-- discover_feed_sources
DROP POLICY IF EXISTS "discover_feed_sources_select_own" ON public.discover_feed_sources;
CREATE POLICY "discover_feed_sources_select_own" ON public.discover_feed_sources
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_feed_sources_insert_own" ON public.discover_feed_sources;
CREATE POLICY "discover_feed_sources_insert_own" ON public.discover_feed_sources
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_feed_sources_update_own" ON public.discover_feed_sources;
CREATE POLICY "discover_feed_sources_update_own" ON public.discover_feed_sources
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_feed_sources_delete_own" ON public.discover_feed_sources;
CREATE POLICY "discover_feed_sources_delete_own" ON public.discover_feed_sources
  FOR DELETE USING (auth.uid() = user_id);

-- discover_bookmarks
DROP POLICY IF EXISTS "discover_bookmarks_select_own" ON public.discover_bookmarks;
CREATE POLICY "discover_bookmarks_select_own" ON public.discover_bookmarks
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_bookmarks_insert_own" ON public.discover_bookmarks;
CREATE POLICY "discover_bookmarks_insert_own" ON public.discover_bookmarks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_bookmarks_update_own" ON public.discover_bookmarks;
CREATE POLICY "discover_bookmarks_update_own" ON public.discover_bookmarks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_bookmarks_delete_own" ON public.discover_bookmarks;
CREATE POLICY "discover_bookmarks_delete_own" ON public.discover_bookmarks
  FOR DELETE USING (auth.uid() = user_id);

-- discover_digests
DROP POLICY IF EXISTS "discover_digests_select_own" ON public.discover_digests;
CREATE POLICY "discover_digests_select_own" ON public.discover_digests
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_digests_insert_own" ON public.discover_digests;
CREATE POLICY "discover_digests_insert_own" ON public.discover_digests
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_digests_update_own" ON public.discover_digests;
CREATE POLICY "discover_digests_update_own" ON public.discover_digests
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "discover_digests_delete_own" ON public.discover_digests;
CREATE POLICY "discover_digests_delete_own" ON public.discover_digests
  FOR DELETE USING (auth.uid() = user_id);

-- wishlist_items
DROP POLICY IF EXISTS "wishlist_items_select_own" ON public.wishlist_items;
CREATE POLICY "wishlist_items_select_own" ON public.wishlist_items
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "wishlist_items_insert_own" ON public.wishlist_items;
CREATE POLICY "wishlist_items_insert_own" ON public.wishlist_items
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "wishlist_items_update_own" ON public.wishlist_items;
CREATE POLICY "wishlist_items_update_own" ON public.wishlist_items
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "wishlist_items_delete_own" ON public.wishlist_items;
CREATE POLICY "wishlist_items_delete_own" ON public.wishlist_items
  FOR DELETE USING (auth.uid() = user_id);
