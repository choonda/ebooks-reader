import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/api/errors';
import {
  formatCitationChipLabel,
  parseCitationSegments,
} from '@/lib/ai/citations';
import { createChatModel } from '@/lib/ai/provider';
import type { CitationItem } from '@/types/domain';

describe('Citation parser & AI multi-provider factory (TC-AI-04, TC-AI-06)', () => {
  it('TC-AI-04: parses valid [cite:<id>] tokens and safely drops hallucinated IDs', () => {
    const manifest: CitationItem[] = [
      {
        id: 'uuid-1',
        sourceType: 'chunk',
        bookId: 'book-1',
        bookTitle: 'Deep Work',
        chapterTitle: 'Rule #1',
        snippet: 'Deliberate rituals protect focus.',
        locator: { type: 'epub', cfi: 'epubcfi(/6/8!/4/2)', page: null },
      },
      {
        id: 'uuid-2',
        sourceType: 'highlight',
        bookId: 'book-1',
        bookTitle: 'Deep Work',
        chapterTitle: 'Rule #2',
        snippet: 'Embrace boredom.',
        locator: { type: 'epub', cfi: 'epubcfi(/6/10!/4/2)', page: null },
      },
    ];

    const segments = parseCitationSegments(
      'Key idea [cite:uuid-1] and [cite:uuid-2] with unknown [cite:fake-999].',
      manifest
    );

    const citationSegments = segments.filter((s) => s.type === 'citation');
    expect(citationSegments).toHaveLength(2);
    expect(citationSegments[0]).toMatchObject({
      type: 'citation',
      displayIndex: 1,
      citation: { id: 'uuid-1' },
    });
    expect(citationSegments[1]).toMatchObject({
      type: 'citation',
      displayIndex: 2,
      citation: { id: 'uuid-2' },
    });

    const combinedText = segments
      .filter((s) => s.type === 'text')
      .map((s) => s.text)
      .join('');
    expect(combinedText).not.toContain('fake-999');
    expect(formatCitationChipLabel(manifest[0])).toBe('Deep Work · Rule #1');
  });

  it('TC-AI-06: instantiates all 4 AI providers and returns 503 SERVICE_UNCONFIGURED when key missing', () => {
    const fullEnv: Record<string, string | undefined> = {
      GOOGLE_GENERATIVE_AI_API_KEY: 'test-google',
      OPENAI_API_KEY: 'test-openai',
      DEEPSEEK_API_KEY: 'test-deepseek',
      OPENROUTER_API_KEY: 'test-openrouter',
    };

    expect(createChatModel({ provider: 'gemini', env: fullEnv }).modelId).toBe(
      'gemini-3.5-flash-lite'
    );
    expect(createChatModel({ provider: 'openai', env: fullEnv }).modelId).toBe(
      'gpt-4o-mini'
    );
    expect(createChatModel({ provider: 'deepseek', env: fullEnv }).modelId).toBe(
      'deepseek-chat'
    );
    expect(
      createChatModel({ provider: 'openrouter', env: fullEnv }).modelId
    ).toBe('google/gemini-2.5-flash');

    const emptyEnv: Record<string, string | undefined> = {};
    for (const provider of ['gemini', 'openai', 'deepseek', 'openrouter'] as const) {
      try {
        createChatModel({ provider, env: emptyEnv });
        expect.unreachable(`Expected 503 for unconfigured ${provider}`);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).status).toBe(503);
        expect((err as AppError).code).toBe('SERVICE_UNCONFIGURED');
      }
    }
  });
});
