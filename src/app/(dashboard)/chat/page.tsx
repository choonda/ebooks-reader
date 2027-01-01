import { GlobalChatView } from '@/components/ai/GlobalChatView';
import { isSupabaseConfigured } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import type { Conversation, ConversationScope } from '@/types/domain';

interface ConversationRow {
  id: string;
  scope: ConversationScope;
  book_id: string | null;
  title: string;
  updated_at: string;
}

export default async function ChatPage() {
  const supabaseConfigured = isSupabaseConfigured();
  let initialConversations: Conversation[] = [];

  if (supabaseConfigured) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data } = await supabase
          .from('ai_conversations')
          .select('id, scope, book_id, title, updated_at')
          .eq('scope', 'library')
          .order('updated_at', { ascending: false })
          .limit(30);

        if (Array.isArray(data)) {
          initialConversations = (data as ConversationRow[]).map((row) => ({
            id: row.id,
            scope: row.scope,
            bookId: row.book_id,
            title: row.title,
            updatedAt: row.updated_at,
          }));
        }
      }
    } catch {
      initialConversations = [];
    }
  }

  return (
    <GlobalChatView
      initialConversations={initialConversations}
      supabaseConfigured={supabaseConfigured}
    />
  );
}
