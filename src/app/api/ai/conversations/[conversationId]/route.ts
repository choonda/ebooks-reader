import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type {
  AiMessage,
  CitationItem,
  Conversation,
  ConversationScope,
  MessageRole,
} from '@/types/domain';

const uuidSchema = z.string().uuid('Invalid conversationId format.');

interface RouteContext {
  params: Promise<{ conversationId: string }>;
}

interface ConversationRow {
  id: string;
  scope: ConversationScope;
  book_id: string | null;
  title: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  role: MessageRole;
  content: string;
  citations: CitationItem[] | null;
  created_at: string;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { conversationId } = await context.params;
    uuidSchema.parse(conversationId);

    const { data: conv, error: convError } = await supabase
      .from('ai_conversations')
      .select('id, scope, book_id, title, updated_at')
      .eq('id', conversationId)
      .maybeSingle<ConversationRow>();

    if (convError) throw new AppError('INTERNAL_ERROR', convError.message, 500);
    if (!conv) throw new AppError('NOT_FOUND', 'Conversation not found.', 404);

    const { data: msgRows, error: msgError } = await supabase
      .from('ai_messages')
      .select('id, role, content, citations, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (msgError) throw new AppError('INTERNAL_ERROR', msgError.message, 500);

    const conversation: Conversation = {
      id: conv.id,
      scope: conv.scope,
      bookId: conv.book_id,
      title: conv.title,
      updatedAt: conv.updated_at,
    };

    const messages: AiMessage[] = ((msgRows ?? []) as MessageRow[]).map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      citations: Array.isArray(m.citations) ? m.citations : [],
      createdAt: m.created_at,
    }));

    return NextResponse.json({ conversation, messages }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { conversationId } = await context.params;
    uuidSchema.parse(conversationId);

    const { error } = await supabase
      .from('ai_conversations')
      .delete()
      .eq('id', conversationId);

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return handleApiError(err);
  }
}
