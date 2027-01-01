import { NotesView } from '@/components/notes/NotesView';
import { isSupabaseConfigured } from '@/lib/env';
import {
  HIGHLIGHT_SELECT_COLUMNS,
  mapHighlightRow,
  type HighlightRow,
} from '@/lib/notes/mapper';
import { createClient } from '@/lib/supabase/server';
import type { Highlight, Tag } from '@/types/domain';

interface TagQueryRow {
  id: string;
  name: string;
  color: string;
  highlight_tags?: Array<{ highlight_id: string }> | null;
}

export default async function NotesPage() {
  const supabaseConfigured = isSupabaseConfigured();
  let initialHighlights: Highlight[] = [];
  let initialTags: Tag[] = [];

  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const [{ data: hlRows }, { data: tagRows }] = await Promise.all([
          supabase
            .from('highlights')
            .select(HIGHLIGHT_SELECT_COLUMNS)
            .order('created_at', { ascending: false }),
          supabase
            .from('tags')
            .select('id, name, color, highlight_tags(highlight_id)')
            .order('name', { ascending: true }),
        ]);

        if (Array.isArray(hlRows)) {
          initialHighlights = (hlRows as unknown as HighlightRow[]).map(
            mapHighlightRow
          );
        }

        if (Array.isArray(tagRows)) {
          initialTags = (tagRows as unknown as TagQueryRow[]).map((row) => ({
            id: row.id,
            name: row.name,
            color: row.color,
            highlightCount: row.highlight_tags?.length ?? 0,
          }));
        }
      }
    } catch {
      initialHighlights = [];
      initialTags = [];
    }
  }

  return (
    <NotesView
      initialHighlights={initialHighlights}
      initialTags={initialTags}
      supabaseConfigured={supabaseConfigured}
    />
  );
}
