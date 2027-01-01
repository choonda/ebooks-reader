import { embed, embedMany } from 'ai';
import { AppError } from '@/lib/api/errors';
import { createGeminiEmbeddingModel } from '@/lib/ai/provider';
import { isGeminiConfigured } from '@/lib/env';

export const EMBEDDING_DIMENSION = 768;

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { statusCode?: number; status?: number; message?: string };
  if (record.statusCode === 429 || record.status === 429) return true;
  if (typeof record.message === 'string' && /\b429\b|rate.?limit|quota/i.test(record.message)) {
    return true;
  }
  return false;
}

async function withBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      if (isRateLimitError(err)) {
        if (attempt >= maxRetries) {
          throw new AppError(
            'UPSTREAM_RATE_LIMIT',
            'Gemini embedding rate limit exceeded. Please retry shortly.',
            429
          );
        }
        const delayMs = 600 * Math.pow(2, attempt);
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(
        'UPSTREAM_ERROR',
        err instanceof Error ? err.message : 'Embedding generation failed.',
        502
      );
    }
  }
}

export function formatVectorLiteral(values: number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}

/**
 * Generates 768-dim Gemini embeddings for a batch of texts (<= 20 chunks per request).
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const model = createGeminiEmbeddingModel();

  return withBackoff(async () => {
    const result = await embedMany({
      model,
      values: texts,
      providerOptions: {
        google: {
          outputDimensionality: EMBEDDING_DIMENSION,
        },
      },
    });
    return result.embeddings;
  });
}

/**
 * Generates a single 768-dim Gemini embedding for a query or highlight.
 */
export async function embedSingleText(text: string): Promise<number[]> {
  const model = createGeminiEmbeddingModel();

  return withBackoff(async () => {
    const result = await embed({
      model,
      value: text,
      providerOptions: {
        google: {
          outputDimensionality: EMBEDDING_DIMENSION,
        },
      },
    });
    return result.embedding;
  });
}

/**
 * Best-effort highlight embedding sync for FR-NOTE-05 so creating/updating highlights
 * embeds quote + note into pgvector when Gemini is configured without blocking offline dev.
 */
export async function tryGenerateHighlightEmbedding(
  quoteText: string,
  noteText: string
): Promise<string | null> {
  if (!isGeminiConfigured()) {
    return null;
  }

  const combined = noteText.trim()
    ? `${quoteText.trim()}\n\n${noteText.trim()}`
    : quoteText.trim();
  if (!combined) return null;

  try {
    const vector = await embedSingleText(combined.slice(0, 4000));
    return formatVectorLiteral(vector);
  } catch {
    return null;
  }
}
