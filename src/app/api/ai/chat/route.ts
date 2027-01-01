import { streamText } from 'ai';
import type { NextRequest } from 'next/server';
import { buildRagChatSystemPrompt } from '@/lib/ai/prompts';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import {
  retrieveBookCitations,
  retrieveLibraryCitations,
} from '@/lib/ai/retrieval';
import { createAiSseResponse } from '@/lib/ai/sse';
import { AppError, handleApiError } from '@/lib/api/errors';
import { aiChatSchema } from '@/lib/api/schemas';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { CitationItem } from '@/types/domain';

interface UsageLike {
  inputTokens?: number;
  outputTokens?: number;
  promptTokens?: number;
  completionTokens?: number;
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = aiChatSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    let bookTitle: string | undefined;
    let citations: CitationItem[] = [];

    if (input.scope === 'book' && input.bookId) {
      const { data: book, error: bookErr } = await supabase
        .from('books')
        .select('id, title, index_status')
        .eq('id', input.bookId)
        .maybeSingle<{ id: string; title: string; index_status: string }>();

      if (bookErr) throw new AppError('INTERNAL_ERROR', bookErr.message, 500);
      if (!book) throw new AppError('NOT_FOUND', 'Book not found.', 404);
      bookTitle = book.title;

      if (book.index_status === 'ready' || book.index_status === 'indexing') {
        citations = await retrieveBookCitations({
          supabase,
          bookId: input.bookId,
          queryText: input.message,
          matchCount: 8,
          maxProgressPct:
            input.spoilerFree && typeof input.currentProgressPct === 'number'
              ? input.currentProgressPct
              : null,
        });
      }
    } else {
      citations = await retrieveLibraryCitations({
        supabase,
        queryText: input.message,
        matchCount: 10,
      });
    }

    // Create or reuse conversation
    let conversationId = input.conversationId ?? null;
    if (conversationId) {
      const { data: existingConv } = await supabase
        .from('ai_conversations')
        .select('id')
        .eq('id', conversationId)
        .maybeSingle<{ id: string }>();
      if (!existingConv) {
        throw new AppError('NOT_FOUND', 'Conversation not found.', 404);
      }
    } else {
      const { data: createdConv, error: convError } = await supabase
        .from('ai_conversations')
        .insert({
          user_id: user.id,
          scope: input.scope,
          book_id: input.scope === 'book' ? input.bookId : null,
          title: input.message.slice(0, 80),
        })
        .select('id')
        .single<{ id: string }>();

      if (convError || !createdConv) {
        throw new AppError(
          'INTERNAL_ERROR',
          convError?.message ?? 'Failed to create conversation.',
          500
        );
      }
      conversationId = createdConv.id;
    }

    // Load recent conversation history for multi-turn coherence
    const { data: historyRows } = await supabase
      .from('ai_messages')
      .select('role, content')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(12);

    const historyMessages = (
      (historyRows ?? []) as Array<{ role: 'user' | 'assistant'; content: string }>
    ).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // Persist incoming user message
    await supabase.from('ai_messages').insert({
      user_id: user.id,
      conversation_id: conversationId,
      role: 'user',
      content: input.message,
      citations: [],
    });

    const systemPrompt = buildRagChatSystemPrompt({
      scope: input.scope,
      bookTitle,
      locale: aiConfig.locale,
      spoilerFree: input.spoilerFree,
      currentProgressPct: input.currentProgressPct,
      citations,
    });

    const result = streamText({
      model,
      system: systemPrompt,
      messages: [...historyMessages, { role: 'user', content: input.message }],
    });

    return createAiSseResponse({
      conversationId,
      citations,
      fullStream: result.fullStream,
      getUsage: async () => {
        const u = (await result.usage) as UsageLike;
        return {
          promptTokens: u.inputTokens ?? u.promptTokens ?? 0,
          completionTokens: u.outputTokens ?? u.completionTokens ?? 0,
        };
      },
      onComplete: async (fullText) => {
        const { data: savedMsg } = await supabase
          .from('ai_messages')
          .insert({
            user_id: user.id,
            conversation_id: conversationId,
            role: 'assistant',
            content: fullText,
            citations,
          })
          .select('id')
          .single<{ id: string }>();

        await supabase
          .from('ai_conversations')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', conversationId);

        return { messageId: savedMsg?.id };
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
