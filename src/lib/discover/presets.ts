import type { SupabaseClient } from '@supabase/supabase-js';
import type { DiscoverFeedSource, FeedLanguage, FeedSourceType } from '@/types/domain';

export interface BuiltinFeedPreset {
  presetKey: string;
  name: string;
  sourceType: FeedSourceType;
  url: string;
  language: FeedLanguage;
  category: string;
}

export const BUILTIN_FEED_PRESETS: BuiltinFeedPreset[] = [
  {
    presetKey: 'hacker_news',
    name: 'Hacker News',
    sourceType: 'hn',
    url: 'https://hacker-news.firebaseio.com/v0/topstories.json',
    language: 'en',
    category: 'tech',
  },
  {
    presetKey: 'the_verge',
    name: 'The Verge',
    sourceType: 'rss',
    url: 'https://www.theverge.com/rss/index.xml',
    language: 'en',
    category: 'tech',
  },
  {
    presetKey: 'ars_technica',
    name: 'Ars Technica',
    sourceType: 'rss',
    url: 'https://feeds.arstechnica.com/arstechnica/technology-lab',
    language: 'en',
    category: 'tech',
  },
  {
    presetKey: 'openai_blog',
    name: 'OpenAI News',
    sourceType: 'rss',
    url: 'https://openai.com/news/rss.xml',
    language: 'en',
    category: 'ai',
  },
  {
    presetKey: 'sspai',
    name: '少数派',
    sourceType: 'rss',
    url: 'https://sspai.com/feed',
    language: 'zh',
    category: 'product',
  },
  {
    presetKey: 'ruanyifeng',
    name: '阮一峰科技爱好者周刊',
    sourceType: 'rss',
    url: 'https://www.ruanyifeng.com/blog/atom.xml',
    language: 'zh',
    category: 'dev',
  },
  {
    presetKey: '36kr',
    name: '36氪',
    sourceType: 'rss',
    url: 'https://36kr.com/feed',
    language: 'zh',
    category: 'tech',
  },
];

export interface FeedSourceRow {
  id: string;
  user_id: string;
  preset_key: string | null;
  name: string;
  source_type: FeedSourceType;
  url: string;
  language: FeedLanguage;
  category: string;
  enabled: boolean;
  is_builtin: boolean;
  created_at: string;
}

export const FEED_SOURCE_SELECT_COLUMNS =
  'id, user_id, preset_key, name, source_type, url, language, category, enabled, is_builtin, created_at';

export function mapFeedSourceRow(row: FeedSourceRow): DiscoverFeedSource {
  return {
    id: row.id,
    presetKey: row.preset_key,
    name: row.name,
    sourceType: row.source_type,
    url: row.url,
    language: row.language,
    category: row.category,
    enabled: row.enabled,
    isBuiltin: row.is_builtin,
  };
}

/**
 * Ensures every built-in preset exists as a toggleable row in discover_feed_sources
 * for the authenticated user, returning the complete ordered source list.
 */
export async function ensureAndListUserSources(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscoverFeedSource[]> {
  const { data: existing, error: fetchError } = await supabase
    .from('discover_feed_sources')
    .select(FEED_SOURCE_SELECT_COLUMNS)
    .eq('user_id', userId)
    .order('is_builtin', { ascending: false })
    .order('created_at', { ascending: true })
    .returns<FeedSourceRow[]>();

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  const existingKeys = new Set(
    (existing ?? []).map((row) => row.preset_key).filter(Boolean)
  );
  const existingUrls = new Set((existing ?? []).map((row) => row.url));

  const missingPresets = BUILTIN_FEED_PRESETS.filter(
    (preset) => !existingKeys.has(preset.presetKey) && !existingUrls.has(preset.url)
  );

  if (missingPresets.length > 0) {
    const rowsToInsert = missingPresets.map((preset) => ({
      user_id: userId,
      preset_key: preset.presetKey,
      name: preset.name,
      source_type: preset.sourceType,
      url: preset.url,
      language: preset.language,
      category: preset.category,
      enabled: true,
      is_builtin: true,
    }));

    await supabase
      .from('discover_feed_sources')
      .upsert(rowsToInsert, { onConflict: 'user_id,url', ignoreDuplicates: true });

    const { data: reloaded, error: reloadError } = await supabase
      .from('discover_feed_sources')
      .select(FEED_SOURCE_SELECT_COLUMNS)
      .eq('user_id', userId)
      .order('is_builtin', { ascending: false })
      .order('created_at', { ascending: true })
      .returns<FeedSourceRow[]>();

    if (reloadError) {
      throw new Error(reloadError.message);
    }

    return (reloaded ?? []).map(mapFeedSourceRow);
  }

  return (existing ?? []).map(mapFeedSourceRow);
}
