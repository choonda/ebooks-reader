import { notFound } from 'next/navigation';
import { ReaderShell } from '@/components/reader/ReaderShell';
import {
  BOOK_SELECT_COLUMNS,
  mapBookRow,
  type BookRow,
} from '@/lib/books/mapper';
import { isSupabaseConfigured } from '@/lib/env';
import {
  HIGHLIGHT_SELECT_COLUMNS,
  mapHighlightRow,
  type HighlightRow,
} from '@/lib/notes/mapper';
import { decodeLocator } from '@/lib/reader/locator';
import { createClient } from '@/lib/supabase/server';
import {
  DEFAULT_THEME_PREFS,
  type Book,
  type Highlight,
  type Tag,
  type ThemePrefs,
} from '@/types/domain';

interface ReaderPageProps {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ jump?: string }>;
}

export default async function ReaderPage({ params, searchParams }: ReaderPageProps) {
  const { bookId } = await params;
  const { jump } = await searchParams;
  const jumpLocator = decodeLocator(jump);
  const supabaseConfigured = isSupabaseConfigured();

  if (!supabaseConfigured) {
    const previewBook: Book = {
      id: bookId,
      title: 'Preview Book',
      author: 'Unknown',
      description: null,
      coverPath: null,
      format: 'epub',
      sourceType: 'upload',
      storagePath: '',
      fileSizeBytes: 0,
      status: 'reading',
      progressPct: 0,
      lastLocator: null,
      indexStatus: 'none',
      indexProgress: 0,
      totalChunks: 0,
      lastReadAt: null,
      createdAt: new Date().toISOString(),
    };

    return (
      <ReaderShell
        book={previewBook}
        initialDownloadUrl={null}
        initialJumpLocator={jumpLocator}
        initialHighlights={[]}
        initialTags={[]}
        initialThemePrefs={DEFAULT_THEME_PREFS}
        supabaseConfigured={false}
      />
    );
  }

  const supabase = await createClient();
  const { data: bookRow } = await supabase
    .from('books')
    .select(BOOK_SELECT_COLUMNS)
    .eq('id', bookId)
    .maybeSingle<BookRow>();

  if (!bookRow) {
    notFound();
  }

  const [{ data: signed }, { data: highlightRows }, { data: tagRows }, { data: settingsRow }] =
    await Promise.all([
      supabase.storage.from('books').createSignedUrl(bookRow.storage_path, 600),
      supabase
        .from('highlights')
        .select(HIGHLIGHT_SELECT_COLUMNS)
        .eq('book_id', bookId)
        .order('progress_pct', { ascending: true }),
      supabase.from('tags').select('id, name, color').order('name', { ascending: true }),
      supabase
        .from('user_settings')
        .select('theme_prefs')
        .maybeSingle<{ theme_prefs: Partial<ThemePrefs> | null }>(),
    ]);

  const book = mapBookRow(bookRow);
  const highlights: Highlight[] = (
    (highlightRows ?? []) as unknown as HighlightRow[]
  ).map(mapHighlightRow);
  const tags: Tag[] = (tagRows ?? []) as Tag[];
  const themePrefs: ThemePrefs = {
    ...DEFAULT_THEME_PREFS,
    ...(settingsRow?.theme_prefs ?? {}),
  };

  return (
    <ReaderShell
      book={book}
      initialDownloadUrl={signed?.signedUrl ?? null}
      initialJumpLocator={jumpLocator}
      initialHighlights={highlights}
      initialTags={tags}
      initialThemePrefs={themePrefs}
      supabaseConfigured={true}
    />
  );
}
