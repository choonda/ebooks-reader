import { streamText } from 'ai';
import type { NextRequest } from 'next/server';
import { buildSummarizeSystemPrompt } from '@/lib/ai/prompts';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import { createAiSseResponse } from '@/lib/ai/sse';
import { AppError, handleApiError } from '@/lib/api/errors';
import { aiSummarizeSchema } from '@/lib/api/schemas';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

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

    const input = aiSummarizeSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    const { data: book, error: bookError } = await supabase
      .from('books')
      .select('id, title')
      .eq('id', input.bookId)
      .maybeSingle<{ id: string; title: string }>();

    if (bookError) throw new AppError('INTERNAL_ERROR', bookError.message, 500);
    if (!book) throw new AppError('NOT_FOUND', 'Book not found.', 404);

    const systemPrompt = buildSummarizeSystemPrompt({
      bookTitle: book.title,
      chapterTitle: input.chapterTitle,
      locale: aiConfig.locale,
    });

    const result = streamText({
      model,
      system: systemPrompt,
      prompt: input.chapterText,
    });

    return createAiSseResponse({
      citations: [],
      fullStream: result.fullStream,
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
