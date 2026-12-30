import { BookshelfView } from '@/components/library/BookshelfView';
import {
  BOOK_SELECT_COLUMNS,
  resolveCoverUrls,
  type BookRow,
} from '@/lib/books/mapper';
import { isSupabaseConfigured } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { Book } from '@/types/domain';

export default async function LibraryPage() {
  const supabaseConfigured = isSupabaseConfigured();
  let initialBooks: Book[] = [];

  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data } = await supabase
          .from('books')
          .select(BOOK_SELECT_COLUMNS)
          .order('last_read_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false });

        if (Array.isArray(data)) {
          initialBooks = await resolveCoverUrls(supabase, data as BookRow[]);
        }
      }
    } catch {
      initialBooks = [];
    }
  }

  return (
    <BookshelfView
      initialBooks={initialBooks}
      supabaseConfigured={supabaseConfigured}
    />
  );
}
