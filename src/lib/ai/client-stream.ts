import type { CitationItem } from '@/types/domain';

export interface SseCallbacks {
  onCitations?: (payload: {
    conversationId: string | null;
    citations: CitationItem[];
  }) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: {
    messageId: string | null;
    usage?: { promptTokens: number; completionTokens: number };
  }) => void;
  onError?: (payload: { code: string; message: string }) => void;
}

/**
 * Consumes an ebooks-reader SSE endpoint (`citations`, `delta`, `done`, `error`).
 */
export async function streamAiSse(
  url: string,
  body: Record<string, unknown>,
  callbacks: SseCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let errMsg = `Request failed (HTTP ${res.status}).`;
    let errCode = 'UPSTREAM_ERROR';
    try {
      const json = await res.json();
      errCode = json?.error?.code ?? errCode;
      errMsg = json?.error?.message ?? errMsg;
    } catch {
      // ignore json parse failure
    }
    callbacks.onError?.({ code: errCode, message: errMsg });
    return;
  }

  if (!res.body) {
    callbacks.onError?.({ code: 'UPSTREAM_ERROR', message: 'Empty SSE stream.' });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchFrame = (rawFrame: string) => {
    const lines = rawFrame.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice('event:'.length).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice('data:'.length).trim());
      }
    }

    if (dataLines.length === 0) return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
    } catch {
      return;
    }

    if (eventName === 'citations') {
      callbacks.onCitations?.({
        conversationId: (parsed.conversationId as string | null) ?? null,
        citations: Array.isArray(parsed.citations)
          ? (parsed.citations as CitationItem[])
          : [],
      });
    } else if (eventName === 'delta') {
      if (typeof parsed.text === 'string') {
        callbacks.onDelta?.(parsed.text);
      }
    } else if (eventName === 'done') {
      callbacks.onDone?.({
        messageId: (parsed.messageId as string | null) ?? null,
        usage: parsed.usage as
          | { promptTokens: number; completionTokens: number }
          | undefined,
      });
    } else if (eventName === 'error') {
      callbacks.onError?.({
        code: String(parsed.code ?? 'UPSTREAM_ERROR'),
        message: String(parsed.message ?? 'Stream error'),
      });
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        if (frame.trim()) {
          dispatchFrame(frame);
        }
      }
    }
    if (buffer.trim()) {
      dispatchFrame(buffer);
    }
  } finally {
    reader.releaseLock();
  }
}
