import { streamText } from 'ai';
import type { NextRequest } from 'next/server';
import { buildExplainSystemPrompt } from '@/lib/ai/prompts';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import { retrieveBookCitations } from '@/lib/ai/retrieval';
import { createAiSseResponse } from '@/lib/ai/sse';
import { AppError, handleApiError } from '@/lib/api/errors';
import { aiExplainSchema } from '@/lib/api/schemas';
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

    const input = aiExplainSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    const { data: book, error: bookError } = await supabase
      .from('books')
      .select('id, title, index_status')
      .eq('id', input.bookId)
      .maybeSingle<{ id: string; title: string; index_status: string }>();

    if (bookError) throw new AppError('INTERNAL_ERROR', bookError.message, 500);
    if (!book) throw new AppError('NOT_FOUND', 'Book not found.', 404);

    // Strictly enforce database-level spoiler-free cap (p_max_progress = currentProgressPct)
    let citations: CitationItem[] = [];
    if (
      input.mode !== 'translate' &&
      (book.index_status === 'ready' || book.index_status === 'indexing')
    ) {
      citations = await retrieveBookCitations({
        supabase,
        bookId: input.bookId,
        queryText: input.selectedText,
        matchCount: 6,
        maxProgressPct: input.currentProgressPct,
      });
    }

    const systemPrompt = buildExplainSystemPrompt({
      bookTitle: book.title,
      mode: input.mode,
      targetLanguage: input.targetLanguage,
      currentProgressPct: input.currentProgressPct,
      locale: aiConfig.locale,
      citations,
    });

    const userPrompt =
      input.mode === 'translate'
        ? `Translate the following passage:\n\n"${input.selectedText}"`
        : `Explain this passage in context (without any spoilers):\n\n"${input.selectedText}"`;

    const result = streamText({
      model,
      system: systemPrompt,
      prompt: userPrompt,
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
