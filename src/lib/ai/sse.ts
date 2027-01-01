import type { CitationItem } from '@/types/domain';

export interface SseStreamOptions {
  conversationId?: string | null;
  citations: CitationItem[];
  textStream?: AsyncIterable<string>;
  fullStream?: AsyncIterable<{
    type: string;
    text?: string;
    textDelta?: string;
    error?: unknown;
  }>;
  getUsage?: () => Promise<{ promptTokens?: number; completionTokens?: number }>;
  onComplete?: (fullText: string) => Promise<{ messageId?: string } | void>;
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function classifyStreamError(err: unknown): { code: string; message: string } {
  if (err && typeof err === 'object') {
    const rec = err as {
      statusCode?: number;
      status?: number;
      code?: string;
      message?: string;
      data?: { error?: { message?: string } };
      responseBody?: string;
    };
    if (rec.statusCode === 429 || rec.status === 429 || rec.code === 'UPSTREAM_RATE_LIMIT') {
      return {
        code: 'UPSTREAM_RATE_LIMIT',
        message: 'AI provider rate limit exceeded (429). Please retry shortly.',
      };
    }
    const detail = rec.data?.error?.message || rec.message;
    if (rec.code && detail) {
      return { code: rec.code, message: detail };
    }
    if (detail) {
      return { code: 'UPSTREAM_ERROR', message: detail };
    }
  }
  if (typeof err === 'string' && err.trim()) {
    return { code: 'UPSTREAM_ERROR', message: err.trim() };
  }
  return {
    code: 'UPSTREAM_ERROR',
    message: 'AI stream interrupted unexpectedly.',
  };
}

/**
 * Wraps a Vercel AI SDK stream (`fullStream` preferred so upstream errors are
 * never swallowed silently, or `textStream` for backward compatibility) into
 * the documented ebooks-reader SSE protocol:
 * - event: citations
 * - event: delta
 * - event: done
 * - event: error (mid-stream failure or empty response)
 */
export function createAiSseResponse(options: SseStreamOptions): Response {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let fullText = '';
      try {
        controller.enqueue(
          encodeSseEvent('citations', {
            conversationId: options.conversationId ?? null,
            citations: options.citations,
          })
        );

        if (options.fullStream) {
          for await (const part of options.fullStream) {
            if (part.type === 'error') {
              throw part.error ?? new Error('AI provider returned a stream error.');
            }
            if (part.type === 'text-delta') {
              const delta = part.text ?? part.textDelta ?? '';
              if (!delta) continue;
              fullText += delta;
              controller.enqueue(encodeSseEvent('delta', { text: delta }));
            }
          }
        } else if (options.textStream) {
          for await (const delta of options.textStream) {
            if (!delta) continue;
            fullText += delta;
            controller.enqueue(encodeSseEvent('delta', { text: delta }));
          }
        }

        if (fullText.trim().length === 0) {
          controller.enqueue(
            encodeSseEvent('error', {
              code: 'EMPTY_RESPONSE',
              message:
                'AI returned an empty response. Please check your AI API key, model name, and quota in Settings.',
            })
          );
          return;
        }

        const completed = options.onComplete ? await options.onComplete(fullText) : undefined;
        const usage: { promptTokens?: number; completionTokens?: number } =
          options.getUsage ? await options.getUsage().catch(() => ({})) : {};

        controller.enqueue(
          encodeSseEvent('done', {
            messageId: completed?.messageId ?? null,
            usage: {
              promptTokens: usage.promptTokens ?? 0,
              completionTokens: usage.completionTokens ?? 0,
            },
          })
        );
      } catch (err) {
        controller.enqueue(encodeSseEvent('error', classifyStreamError(err)));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
