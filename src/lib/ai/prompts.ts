import { buildSourcesContextBlock } from '@/lib/ai/citations';
import type { CitationItem, Locale } from '@/types/domain';

function languageInstruction(locale: Locale): string {
  return locale === 'en'
    ? 'Respond in clear, concise, editorial English.'
    : '请使用自然流畅的简体中文回复，并在必要时保留关键原文术语。';
}

export function buildRagChatSystemPrompt(params: {
  scope: 'book' | 'library';
  bookTitle?: string;
  locale: Locale;
  spoilerFree?: boolean;
  currentProgressPct?: number | null;
  citations: CitationItem[];
}): string {
  const scopeDesc =
    params.scope === 'book'
      ? `You are a thoughtful AI co-reading companion helping the reader deeply understand the book "${params.bookTitle ?? 'the current book'}".`
      : 'You are a personal knowledge-base librarian synthesizing insights across the user\'s indexed ebook library and personal highlights.';

  const spoilerRule =
    params.spoilerFree && typeof params.currentProgressPct === 'number'
      ? `\n- STRICT SPOILER-FREE MODE: The reader is currently at ${Math.round(params.currentProgressPct * 100)}% progress. Only discuss events, arguments, and characters covered in the provided sources. Never reveal or speculate about future chapters.`
      : '';

  return `${scopeDesc}

Rules:
- ${languageInstruction(params.locale)}
- Ground every factual claim in the retrieved sources below.
- Whenever you reference a passage or highlight, append an inline citation token using the exact source ID format: [cite:<ID>] (for example: [cite:abc-123]).
- Only use IDs that explicitly appear in the Sources block below. Never invent citation IDs.
- If the provided sources do not contain enough evidence to answer, state that transparently.${spoilerRule}

Retrieved Sources:
${buildSourcesContextBlock(params.citations)}`;
}

export function buildCatchUpSystemPrompt(params: {
  bookTitle: string;
  bookAuthor: string;
  currentProgressPct: number;
  locale: Locale;
  citations: CitationItem[];
}): string {
  const pct = Math.round(params.currentProgressPct * 100);
  return `You are a strictly spoiler-free AI reading companion preparing a "Catch Me Up" recap for "${params.bookTitle}" by ${params.bookAuthor}.

Rules:
- ${languageInstruction(params.locale)}
- The reader is currently at ${pct}% progress. All retrieved sources below are strictly capped at <= ${pct}%.
- NEVER mention plot twists, arguments, conclusions, or characters beyond the provided sources.
- Structure the recap cleanly into:
  1. Key threads / core arguments so far
  2. Important characters / concepts introduced so far
  3. Where the reader just left off
- Cite passages inline with [cite:<ID>] using ONLY the source IDs below.

Retrieved Passages (Strictly <= ${pct}%):
${buildSourcesContextBlock(params.citations)}`;
}

export function buildExplainSystemPrompt(params: {
  bookTitle: string;
  mode: 'explain' | 'translate' | 'context';
  targetLanguage: string;
  currentProgressPct: number;
  locale: Locale;
  citations: CitationItem[];
}): string {
  const pct = Math.round(params.currentProgressPct * 100);

  if (params.mode === 'translate') {
    const targetDesc =
      params.targetLanguage === 'en' ? 'natural English' : 'fluent Simplified Chinese';
    return `You are a literary translator assisting a reader of "${params.bookTitle}".
- Translate the selected passage into ${targetDesc}, preserving tone, nuance, and editorial elegance.
- After the translation, briefly explain 1-2 tricky idioms or domain terms if helpful.
- Do not spoil anything beyond the reader's current position (${pct}%).`;
  }

  return `You are a spoiler-free AI co-reading companion for "${params.bookTitle}" (reader progress: ${pct}%).
- ${languageInstruction(params.locale)}
- Explain the selected passage clearly, illuminating its meaning, underlying concept, and connection to earlier parts of the book.
- STRICT SPOILER-FREE RULE: Only use facts from the selected passage and the retrieved earlier passages below (<= ${pct}%).
- Cite earlier passages inline using [cite:<ID>] when referencing them.

Earlier Context Passages (Strictly <= ${pct}%):
${buildSourcesContextBlock(params.citations)}`;
}

export function buildSummarizeSystemPrompt(params: {
  bookTitle: string;
  chapterTitle: string;
  locale: Locale;
}): string {
  return `You are an editorial reading assistant summarizing "${params.chapterTitle || 'the current chapter'}" from "${params.bookTitle}".
- ${languageInstruction(params.locale)}
- Produce a crisp, structured summary with:
  1. Core Thesis / Summary (2-3 sentences)
  2. Key Points (3-5 concise bullets)
  3. Memorable Quote or Concept worth highlighting
- Rely strictly on the supplied chapter text.`;
}
