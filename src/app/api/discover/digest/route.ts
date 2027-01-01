import { NextResponse, type NextRequest } from 'next/server';
import { createChatModel, resolveUserAiConfig } from '@/lib/ai/provider';
import { AppError, handleApiError } from '@/lib/api/errors';
import { generateDigestSchema } from '@/lib/api/schemas';
import { aggregateFeedSources } from '@/lib/discover/aggregator';
import { generateDailyDigest } from '@/lib/discover/ai-discover';
import {
  DISCOVER_DIGEST_SELECT,
  mapDiscoverDigestRow,
  type DiscoverDigestRow,
} from '@/lib/discover/mappers';
import { ensureAndListUserSources } from '@/lib/discover/presets';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { Locale } from '@/types/domain';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function GET(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();
    const { searchParams } = new URL(request.url);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);

    const rawDate = searchParams.get('date')?.trim();
    const digestDate =
      rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIsoDate();
    const rawLocale = searchParams.get('locale');
    const locale: Locale =
      rawLocale === 'zh' || rawLocale === 'en' ? rawLocale : aiConfig.locale;

    const { data, error } = await supabase
      .from('discover_digests')
      .select(DISCOVER_DIGEST_SELECT)
      .eq('user_id', user.id)
      .eq('digest_date', digestDate)
      .eq('locale', locale)
      .maybeSingle<DiscoverDigestRow>();

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({
      digest: data ? mapDiscoverDigestRow(data) : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown = {};
    const text = await request.text();
    if (text.trim()) {
      try {
        rawBody = JSON.parse(text);
      } catch {
        throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
      }
    }

    const input = generateDigestSchema.parse(rawBody);
    const aiConfig = await resolveUserAiConfig(supabase, user.id);
    const digestDate = input.date ?? todayIsoDate();
    const locale: Locale = input.locale ?? aiConfig.locale;

    // Return cached digest for the day unless force regeneration was requested
    if (!input.force) {
      const { data: cached } = await supabase
        .from('discover_digests')
        .select(DISCOVER_DIGEST_SELECT)
        .eq('user_id', user.id)
        .eq('digest_date', digestDate)
        .eq('locale', locale)
        .maybeSingle<DiscoverDigestRow>();

      if (cached) {
        return NextResponse.json({
          digest: mapDiscoverDigestRow(cached),
          cached: true,
        });
      }
    }

    const sources = await ensureAndListUserSources(supabase, user.id);
    const aggregated = await aggregateFeedSources(sources, { refresh: input.force });

    const { model } = createChatModel({
      provider: aiConfig.provider,
      model: aiConfig.model,
      customBaseUrl: aiConfig.customBaseUrl,
    });

    const generated = await generateDailyDigest({
      items: aggregated.items,
      locale,
      model,
    });

    const { data: saved, error: saveError } = await supabase
      .from('discover_digests')
      .upsert(
        {
          user_id: user.id,
          digest_date: digestDate,
          locale,
          summary_markdown: generated.summaryMarkdown,
          highlights: generated.highlights,
          source_count: generated.sourceCount,
        },
        { onConflict: 'user_id,digest_date,locale' }
      )
      .select(DISCOVER_DIGEST_SELECT)
      .single<DiscoverDigestRow>();

    if (saveError || !saved) {
      throw new AppError(
        'INTERNAL_ERROR',
        saveError?.message ?? 'Failed to cache generated daily digest.',
        500
      );
    }

    return NextResponse.json({
      digest: mapDiscoverDigestRow(saved),
      cached: false,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
