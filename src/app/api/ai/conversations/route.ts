import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AppError, handleApiError } from '@/lib/api/errors';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { Conversation, ConversationScope } from '@/types/domain';

const scopeSchema = z.enum(['book', 'library']);
const uuidSchema = z.string().uuid();

interface ConversationRow {
  id: string;
  scope: ConversationScope;
  book_id: string | null;
  title: string;
  updated_at: string;
}

export async function GET(request: NextRequest) {
  try {
    const { supabase } = await requireAuthenticatedContext();
    const { searchParams } = request.nextUrl;

    const scopeParam = searchParams.get('scope');
    const bookIdParam = searchParams.get('bookId');

    let query = supabase
      .from('ai_conversations')
      .select('id, scope, book_id, title, updated_at')
      .order('updated_at', { ascending: false })
      .limit(50);

    if (scopeParam) {
      query = query.eq('scope', scopeSchema.parse(scopeParam));
    }

    if (bookIdParam) {
      query = query.eq('book_id', uuidSchema.parse(bookIdParam));
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    const conversations: Conversation[] = ((data ?? []) as ConversationRow[]).map(
      (row) => ({
        id: row.id,
        scope: row.scope,
        bookId: row.book_id,
        title: row.title,
        updatedAt: row.updated_at,
      })
    );

    return NextResponse.json({ conversations }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
