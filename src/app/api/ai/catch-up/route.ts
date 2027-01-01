import { streamText } from 'ai';
import type { NextRequest } from 'next/server';
import { buildCatchUpSystemPrompt } from '@/lib/ai/prompts';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import { retrieveBookCitations } from '@/lib/ai/retrieval';
import { createAiSseResponse } from '@/lib/ai/sse';
import { AppError, handleApiError } from '@/lib/api/errors';
import { aiCatchUpSchema } from '@/lib/api/schemas';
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

    const input = aiCatchUpSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    const { data: book, error: bookError } = await supabase
      .from('books')
      .select('id, title, author, description, index_status')
      .eq('id', input.bookId)
      .maybeSingle<{
        id: string;
        title: string;
        author: string;
        description: string | null;
        index_status: string;
      }>();

    if (bookError) throw new AppError('INTERNAL_ERROR', bookError.message, 500);
    if (!book) throw new AppError('NOT_FOUND', 'Book not found.', 404);

    // Strictly enforce database-level spoiler-free cap (ADR-0004)
    let citations: CitationItem[] = [];
    if (book.index_status === 'ready' || book.index_status === 'indexing') {
      citations = await retrieveBookCitations({
        supabase,
        bookId: input.bookId,
        queryText: `Main plot, key characters, themes, and arguments so far in ${book.title}`,
        matchCount: 10,
        maxProgressPct: input.currentProgressPct,
      });
    }

    const systemPrompt = buildCatchUpSystemPrompt({
      bookTitle: book.title,
      bookAuthor: book.author,
      currentProgressPct: input.currentProgressPct,
      locale: aiConfig.locale,
      citations,
    });

    const pct = Math.round(input.currentProgressPct * 100);
    const fallbackMeta =
      citations.length === 0 && book.description
        ? `\n\nBook synopsis: ${book.description}`
        : '';

    const result = streamText({
      model,
      system: systemPrompt,
      prompt: `Please give me a spoiler-free Catch Me Up recap up to my current reading progress (${pct}%).${fallbackMeta}`,
    });

    return createAiSseResponse({
      citations,
      textStream: result.textStream,
      getUsage: async () => {
        const u = (await result.usage) as UsageLike;
        return {
          promptTokens: u.inputTokens ?? u.promptTokens ?? 0,
          completionTokens: u.outputTokens ?? u.completionTokens ?? 0,
        };
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
