import { generateText, type LanguageModel } from 'ai';
import { AppError } from '@/lib/api/errors';
import { searchMetadataCandidates } from '@/lib/book-sources/metadata';
import type {
  AiBookPick,
  DiscoverDigestHighlight,
  DiscoverFeedItem,
  Locale,
  MetadataCandidate,
} from '@/types/domain';

export interface GeneratedDigestPayload {
  summaryMarkdown: string;
  highlights: DiscoverDigestHighlight[];
  sourceCount: number;
}

export interface RawAiBookPick {
  title: string;
  author: string;
  reason: string;
  tags: string[];
}

export const BOOK_PICK_TOPICS = [
  'ai_tech',
  'engineering',
  'product_business',
  'scifi',
  'psychology',
  'history_society',
] as const;

/**
 * Extracts a JSON object from LLM text output, handling optional ```json fences.
 */
export function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  try {
    const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Selects a balanced mix of EN and ZH headlines (up to maxItems) so bilingual
 * feeds are fairly represented in the Daily Digest.
 */
export function selectHeadlinesForDigest(
  items: DiscoverFeedItem[],
  maxItems = 24
): DiscoverFeedItem[] {
  const zh = items.filter((i) => i.language === 'zh');
  const en = items.filter((i) => i.language === 'en');
  const half = Math.floor(maxItems / 2);

  const picked: DiscoverFeedItem[] = [];
  const used = new Set<string>();

  const pushUnique = (list: DiscoverFeedItem[], limit: number) => {
    let added = 0;
    for (const item of list) {
      if (added >= limit || picked.length >= maxItems) break;
      if (used.has(item.url)) continue;
      used.add(item.url);
      picked.push(item);
      added += 1;
    }
  };

  pushUnique(zh, half);
  pushUnique(en, half);
  // Top up remaining slots from whichever language has more items
  pushUnique(items, maxItems - picked.length);

  return picked;
}

export function parseDigestOutput(
  rawText: string,
  candidates: DiscoverFeedItem[]
): GeneratedDigestPayload {
  const parsed = extractJsonObject(rawText);
  const highlights: DiscoverDigestHighlight[] = [];
  const seenUrls = new Set<string>();

  if (parsed && Array.isArray(parsed.highlights)) {
    for (const rawEntry of parsed.highlights) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const entry = rawEntry as Record<string, unknown>;
      const idx = Number(entry.index);
      const sourceItem =
        Number.isInteger(idx) && idx >= 1 && idx <= candidates.length
          ? candidates[idx - 1]
          : null;

      if (!sourceItem || seenUrls.has(sourceItem.url)) continue;
      seenUrls.add(sourceItem.url);

      const title =
        typeof entry.title === 'string' && entry.title.trim()
          ? entry.title.trim()
          : sourceItem.title;
      const takeaway =
        typeof entry.takeaway === 'string' && entry.takeaway.trim()
          ? entry.takeaway.trim()
          : sourceItem.summary || sourceItem.title;

      highlights.push({
        title,
        takeaway,
        url: sourceItem.url,
        sourceName: sourceItem.sourceName,
        language: sourceItem.language,
      });

      if (highlights.length >= 8) break;
    }
  }

  const summaryMarkdown =
    parsed && typeof parsed.summaryMarkdown === 'string' && parsed.summaryMarkdown.trim()
      ? parsed.summaryMarkdown.trim()
      : rawText.trim().slice(0, 600);

  if (highlights.length === 0) {
    for (const fallback of candidates.slice(0, 5)) {
      highlights.push({
        title: fallback.title,
        takeaway: fallback.summary || fallback.title,
        url: fallback.url,
        sourceName: fallback.sourceName,
        language: fallback.language,
      });
    }
  }

  return {
    summaryMarkdown,
    highlights,
    sourceCount: candidates.length,
  };
}

export async function generateDailyDigest(options: {
  items: DiscoverFeedItem[];
  locale: Locale;
  model: LanguageModel;
}): Promise<GeneratedDigestPayload> {
  const candidates = selectHeadlinesForDigest(options.items, 24);
  if (candidates.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'No feed headlines are available to summarize right now.',
      400
    );
  }

  const languageDirective =
    options.locale === 'zh'
      ? '请全部使用简洁流畅的简体中文输出（英文科技新闻请自然翻译成中文标题和要点，关键专有名词可保留英文）。'
      : 'Respond completely in crisp, clear English (translate Chinese headlines naturally into English).';

  const numberedFeed = candidates
    .map((item, i) => {
      const snippet = item.summary ? ` — ${item.summary.slice(0, 160)}` : '';
      return `[${i + 1}] (${item.sourceName} · ${item.language.toUpperCase()}) ${item.title}${snippet}`;
    })
    .join('\n');

  const prompt = [
    'You are an editorial tech briefing curator.',
    languageDirective,
    'From the numbered headlines below, write:',
    '1. "summaryMarkdown": a 2-3 sentence high-signal overview of today’s main themes.',
    '2. "highlights": 5 to 8 of the most interesting or high-impact stories. Each highlight MUST reference the exact 1-based "index" from the list, provide a crisp localized "title", and a 1-sentence "takeaway" explaining why it matters.',
    'Return ONLY valid JSON matching this shape (no extra prose):',
    '{"summaryMarkdown":"...","highlights":[{"index":1,"title":"...","takeaway":"..."}]}',
    '',
    'Headlines:',
    numberedFeed,
  ].join('\n');

  try {
    const result = await generateText({
      model: options.model,
      prompt,
      temperature: 0.3,
    });
    return parseDigestOutput(result.text, candidates);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'UPSTREAM_ERROR',
      err instanceof Error ? err.message : 'Failed to generate AI Daily Digest.',
      502
    );
  }
}

export function parseBookPicksOutput(rawText: string): RawAiBookPick[] {
  const parsed = extractJsonObject(rawText);
  if (!parsed || !Array.isArray(parsed.picks)) {
    return [];
  }

  const seen = new Set<string>();
  const picks: RawAiBookPick[] = [];

  for (const raw of parsed.picks) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const author = typeof obj.author === 'string' ? obj.author.trim() : 'Unknown';
    const reason = typeof obj.reason === 'string' ? obj.reason.trim() : '';
    const tags = Array.isArray(obj.tags)
      ? obj.tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 32))
          .slice(0, 4)
      : [];

    if (!title) continue;
    const dedupeKey = title.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    picks.push({
      title: title.slice(0, 200),
      author: (author || 'Unknown').slice(0, 160),
      reason: reason.slice(0, 600),
      tags,
    });

    if (picks.length >= 6) break;
  }

  return picks;
}

function chooseBestMetadataMatch(
  pick: RawAiBookPick,
  candidates: MetadataCandidate[]
): MetadataCandidate | null {
  if (candidates.length === 0) return null;
  const lowerTitle = pick.title.toLowerCase();
  const exact = candidates.find((c) => c.title.toLowerCase().includes(lowerTitle));
  if (exact) return exact;
  const withCover = candidates.find((c) => Boolean(c.coverUrl));
  return withCover ?? candidates[0];
}

export async function generateVerifiedBookPicks(options: {
  topics: string[];
  prompt: string;
  bookshelfBooks?: Array<{ title: string; author: string }>;
  locale: Locale;
  model: LanguageModel;
  metadataLookupFn?: (params: {
    query?: string;
    isbn?: string;
  }) => Promise<MetadataCandidate[]>;
}): Promise<AiBookPick[]> {
  const lookupFn = options.metadataLookupFn ?? searchMetadataCandidates;

  const languageDirective =
    options.locale === 'zh'
      ? '推荐理由和标签请用简体中文撰写；推荐书单可以包含高口碑的英文原版或中文好书（书名请尽量准确以便检索真实封面）。'
      : 'Write recommendation reasons and tags in English; recommend real, well-known, verifiable published books.';

  const shelfSection =
    options.bookshelfBooks && options.bookshelfBooks.length > 0
      ? `Books already on the user's bookshelf (use for taste signals and DO NOT recommend duplicates):\n${options.bookshelfBooks
          .slice(0, 20)
          .map((b) => `- ${b.title} by ${b.author}`)
          .join('\n')}`
      : '';

  const topicLine =
    options.topics.length > 0
      ? `Selected interest topics: ${options.topics.join(', ')}`
      : 'Selected interest topics: technology, deep thinking, and notable non-fiction/fiction';

  const customLine = options.prompt.trim()
    ? `User specific request: ${options.prompt.trim()}`
    : '';

  const llmPrompt = [
    'You are a thoughtful literary and non-fiction book curator.',
    languageDirective,
    'Recommend 5 to 6 REAL, genuinely published, high-signal books (never invent fake titles or authors).',
    topicLine,
    customLine,
    shelfSection,
    'Return ONLY valid JSON matching this exact shape (no extra prose):',
    '{"picks":[{"title":"Exact Book Title","author":"Author Name","reason":"2 crisp sentences explaining why it is uniquely worth reading","tags":["Tag1","Tag2"]}]}',
  ]
    .filter(Boolean)
    .join('\n\n');

  let rawText: string;
  try {
    const result = await generateText({
      model: options.model,
      prompt: llmPrompt,
      temperature: 0.6,
    });
    rawText = result.text;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'UPSTREAM_ERROR',
      err instanceof Error ? err.message : 'Failed to generate AI book picks.',
      502
    );
  }

  const rawPicks = parseBookPicksOutput(rawText);
  if (rawPicks.length === 0) {
    throw new AppError(
      'UPSTREAM_ERROR',
      'AI returned an unexpected format for book recommendations. Please retry.',
      502
    );
  }

  // Concurrently enrich each AI pick via Google Books / Open Library
  const enriched = await Promise.all(
    rawPicks.map(async (pick): Promise<AiBookPick> => {
      try {
        const candidates = await lookupFn({
          query: `${pick.title} ${pick.author === 'Unknown' ? '' : pick.author}`.trim(),
        });
        const best = chooseBestMetadataMatch(pick, candidates);
        if (best) {
          return {
            title: pick.title,
            author: pick.author !== 'Unknown' ? pick.author : best.author,
            reason: pick.reason,
            tags: pick.tags,
            description: best.description ?? null,
            coverUrl: best.coverUrl ?? null,
            isbn: best.isbn ?? null,
            verified: true,
          };
        }
      } catch {
        // Non-fatal metadata enrichment fallback
      }

      return {
        title: pick.title,
        author: pick.author,
        reason: pick.reason,
        tags: pick.tags,
        description: null,
        coverUrl: null,
        isbn: null,
        verified: false,
      };
    })
  );

  return enriched;
}
