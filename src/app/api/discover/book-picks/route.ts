import { NextResponse, type NextRequest } from 'next/server';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import { AppError, handleApiError } from '@/lib/api/errors';
import { generateBookPicksSchema } from '@/lib/api/schemas';
import { generateVerifiedBookPicks } from '@/lib/discover/ai-discover';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = generateBookPicksSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const locale = input.locale ?? aiConfig.locale;

    let bookshelfBooks: Array<{ title: string; author: string }> = [];
    if (input.includeBookshelf) {
      const { data: rows } = await supabase
        .from('books')
        .select('title, author')
        .eq('user_id', user.id)
        .order('last_read_at', { ascending: false, nullsFirst: false })
        .limit(20)
        .returns<Array<{ title: string; author: string }>>();
      bookshelfBooks = rows ?? [];
    }

    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    const picks = await generateVerifiedBookPicks({
      topics: input.topics,
      prompt: input.prompt,
      bookshelfBooks,
      locale,
      model,
    });

    return NextResponse.json({ picks });
  } catch (err) {
    return handleApiError(err);
  }
}
