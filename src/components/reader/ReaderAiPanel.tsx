'use client';

import * as React from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { ChatMessageList } from '@/components/ai/ChatMessageList';
import { IndexProgressModal } from '@/components/library/IndexProgressModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { streamAiSse } from '@/lib/ai/client-stream';
import type { AiMessage, Book, CitationItem, IndexStatus } from '@/types/domain';

export interface PendingExplainRequest {
  id: number;
  mode: 'explain' | 'translate';
  selectedText: string;
}

interface ReaderAiPanelProps {
  book: Book;
  currentProgressPct: number;
  supabaseConfigured: boolean;
  pendingExplain?: PendingExplainRequest | null;
  onExplainHandled?: () => void;
  onJumpToCitation: (citation: CitationItem) => void;
}

export function ReaderAiPanel({
  book,
  currentProgressPct,
  supabaseConfigured,
  pendingExplain,
  onExplainHandled,
  onJumpToCitation,
}: ReaderAiPanelProps) {
  const t = useTranslations('ai');
  const tReader = useTranslations('reader');
  const locale = useLocale();

  const [indexState, setIndexState] = React.useState<{
    status: IndexStatus;
    progress: number;
    totalChunks: number;
  }>({
    status: book.indexStatus,
    progress: book.indexProgress,
    totalChunks: book.totalChunks,
  });
  const [indexModalOpen, setIndexModalOpen] = React.useState(false);

  const [spoilerFree, setSpoilerFree] = React.useState(currentProgressPct < 0.95);
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<AiMessage[]>([]);
  const [input, setInput] = React.useState('');
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const lastHandledExplainIdRef = React.useRef<number | null>(null);
  const progressPercent = Math.round(Math.min(1, Math.max(0, currentProgressPct)) * 100);

  // Load most recent conversation for this book on mount
  React.useEffect(() => {
    if (!supabaseConfigured) return;

    let cancelled = false;
    void fetch(`/api/ai/conversations?scope=book&bookId=${book.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(async (payload) => {
        if (cancelled || !payload?.conversations?.length) return;
        const latest = payload.conversations[0];
        const msgRes = await fetch(`/api/ai/conversations/${latest.id}`);
        if (!msgRes.ok || cancelled) return;
        const detail = await msgRes.json();
        if (!cancelled) {
          setConversationId(latest.id);
          setMessages(Array.isArray(detail.messages) ? detail.messages : []);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [book.id, supabaseConfigured]);

  const runStreamEndpoint = React.useCallback(
    async (
      endpoint: string,
      payload: Record<string, unknown>,
      userDisplayText: string
    ) => {
      if (!supabaseConfigured) {
        setErrorMessage(t('unconfiguredHint'));
        return;
      }

      setErrorMessage(null);
      setIsStreaming(true);

      const userMsgId = `u-${Date.now()}`;
      const assistantMsgId = `a-${Date.now() + 1}`;

      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: 'user',
          content: userDisplayText,
          citations: [],
          createdAt: new Date().toISOString(),
        },
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          citations: [],
          createdAt: new Date().toISOString(),
        },
      ]);

      try {
        let receivedText = false;
        await streamAiSse(endpoint, payload, {
          onCitations: ({ conversationId: nextConvId, citations }) => {
            if (nextConvId) {
              setConversationId(nextConvId);
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, citations } : m
              )
            );
          },
          onDelta: (delta) => {
            if (delta) receivedText = true;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, content: m.content + delta }
                  : m
              )
            );
          },
          onError: ({ message }) => {
            setErrorMessage(message);
            if (!receivedText) {
              setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
            }
          },
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'AI request failed.'
        );
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantMsgId || m.content.trim().length > 0)
        );
      } finally {
        setIsStreaming(false);
      }
    },
    [supabaseConfigured, t]
  );

  // React to SelectionPopover Explain / Translate trigger
  React.useEffect(() => {
    if (
      !pendingExplain ||
      pendingExplain.id === lastHandledExplainIdRef.current ||
      isStreaming
    ) {
      return;
    }

    lastHandledExplainIdRef.current = pendingExplain.id;
    onExplainHandled?.();

    const label =
      pendingExplain.mode === 'translate'
        ? `${tReader('selectionAiTranslate')}: “${pendingExplain.selectedText.slice(0, 140)}”`
        : `${tReader('selectionAiExplain')}: “${pendingExplain.selectedText.slice(0, 140)}”`;

    void runStreamEndpoint(
      '/api/ai/explain',
      {
        bookId: book.id,
        selectedText: pendingExplain.selectedText,
        mode: pendingExplain.mode,
        targetLanguage: locale === 'en' ? 'en' : 'zh',
        currentProgressPct,
      },
      label
    );
  }, [
    pendingExplain,
    isStreaming,
    onExplainHandled,
    runStreamEndpoint,
    book.id,
    locale,
    currentProgressPct,
    tReader,
  ]);

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');

    void runStreamEndpoint(
      '/api/ai/chat',
      {
        scope: 'book',
        bookId: book.id,
        conversationId,
        message: trimmed,
        spoilerFree,
        currentProgressPct,
      },
      trimmed
    );
  };

  const handleCatchMeUp = () => {
    if (isStreaming) return;
    void runStreamEndpoint(
      '/api/ai/catch-up',
      {
        bookId: book.id,
        currentProgressPct,
      },
      `${t('catchMeUp')} (${progressPercent}%)`
    );
  };

  const bookWithLatestIndex: Book = {
    ...book,
    indexStatus: indexState.status,
    indexProgress: indexState.progress,
    totalChunks: indexState.totalChunks,
  };

  return (
    <div className="flex h-full flex-col bg-[var(--bg-surface)]">
      {/* Header & Index Trigger */}
      <div className="space-y-2.5 border-b border-[var(--border-subtle)] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="size-4 text-[var(--accent-primary)]" />
            <h2 className="font-serif text-sm font-semibold text-[var(--ink-primary)]">
              {tReader('aiStudioTitle')}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIndexModalOpen(true)}
            className="cursor-pointer"
          >
            <Badge
              variant={
                indexState.status === 'ready'
                  ? 'ready'
                  : indexState.status === 'indexing'
                    ? 'indexing'
                    : indexState.status === 'failed'
                      ? 'failed'
                      : 'none'
              }
            >
              {indexState.status === 'ready'
                ? 'AI ✓'
                : indexState.status === 'indexing'
                  ? `${indexState.progress}%`
                  : t('buildIndex')}
            </Badge>
          </button>
        </div>

        {/* Quick Actions: Catch Me Up + Spoiler-Free Toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={isStreaming}
            onClick={handleCatchMeUp}
            className="h-7 flex-1 text-[11px]"
          >
            <BookOpenCheck className="size-3.5 text-[var(--accent-primary)]" />
            <span>{t('catchMeUp')}</span>
          </Button>

          <button
            type="button"
            onClick={() => setSpoilerFree((prev) => !prev)}
            className={`inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
              spoilerFree
                ? 'border-[var(--accent-primary)]/40 bg-[var(--badge-indexing-bg)] text-[var(--badge-indexing-fg)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)]'
            }`}
          >
            <ShieldCheck className="size-3" />
            <span>
              {spoilerFree
                ? t('spoilerFreeOn', { progress: progressPercent })
                : t('spoilerFreeOff')}
            </span>
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
        {indexState.status !== 'ready' && (
          <div className="mb-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
            <p>{t('notIndexedNotice')}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIndexModalOpen(true)}
              className="mt-2 h-7 text-xs"
            >
              <Sparkles className="size-3 text-[var(--accent-primary)]" />
              <span>{t('buildIndex')}</span>
            </Button>
          </div>
        )}

        {messages.length === 0 ? (
          <p className="py-6 text-center text-xs leading-relaxed text-[var(--ink-secondary)]">
            {tReader('aiStudioDesc')}
          </p>
        ) : (
          <ChatMessageList
            messages={messages}
            isStreaming={isStreaming}
            onSelectCitation={onJumpToCitation}
          />
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] p-2.5 text-xs text-[var(--badge-failed-fg)]"
          >
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {/* Chat Composer */}
      <form
        onSubmit={handleSendChat}
        className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('inputPlaceholder')}
          disabled={isStreaming}
          className="h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] sm:h-9 sm:text-xs"
        />
        <Button
          type="submit"
          size="icon"
          disabled={isStreaming || !input.trim()}
          aria-label={t('send')}
          className="size-10 shrink-0 sm:size-9"
        >
          {isStreaming ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Send className="size-4" />
          )}
        </Button>
      </form>

      <IndexProgressModal
        book={bookWithLatestIndex}
        open={indexModalOpen}
        onOpenChange={setIndexModalOpen}
        onProgressUpdated={({ indexStatus, indexProgress, totalChunks }) => {
          setIndexState((prev) => ({
            status: indexStatus,
            progress: indexProgress,
            totalChunks: totalChunks ?? prev.totalChunks,
          }));
        }}
      />
    </div>
  );
}
