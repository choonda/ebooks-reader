'use client';

import * as React from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ChatMessageList } from '@/components/ai/ChatMessageList';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { streamAiSse } from '@/lib/ai/client-stream';
import { cn } from '@/lib/utils';
import type { AiMessage, Conversation } from '@/types/domain';

interface GlobalChatViewProps {
  initialConversations: Conversation[];
  supabaseConfigured: boolean;
}

export function GlobalChatView({
  initialConversations,
  supabaseConfigured,
}: GlobalChatViewProps) {
  const t = useTranslations('ai');

  const [conversations, setConversations] =
    React.useState<Conversation[]>(initialConversations);
  const [activeConvId, setActiveConvId] = React.useState<string | null>(
    initialConversations[0]?.id ?? null
  );
  const [messages, setMessages] = React.useState<AiMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = React.useState(false);

  const [input, setInput] = React.useState('');
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Load messages when selecting an existing conversation
  React.useEffect(() => {
    if (!activeConvId || !supabaseConfigured) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setIsLoadingMessages(true);
    void fetch(`/api/ai/conversations/${activeConvId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (!cancelled && payload?.messages) {
          setMessages(payload.messages as AiMessage[]);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConvId, supabaseConfigured]);

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setErrorMessage(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    const res = await fetch(`/api/ai/conversations/${convId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    if (!supabaseConfigured) {
      setErrorMessage(t('unconfiguredHint'));
      return;
    }

    setInput('');
    setErrorMessage(null);
    setIsStreaming(true);

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now() + 1}`;
    const existingConvId = activeConvId;

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        content: trimmed,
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
      await streamAiSse(
        '/api/ai/chat',
        {
          scope: 'library',
          conversationId: existingConvId,
          message: trimmed,
        },
        {
          onCitations: ({ conversationId: nextConvId, citations }) => {
            if (nextConvId && nextConvId !== existingConvId) {
              setActiveConvId(nextConvId);
              setConversations((prev) => {
                if (prev.some((c) => c.id === nextConvId)) return prev;
                return [
                  {
                    id: nextConvId,
                    scope: 'library',
                    bookId: null,
                    title: trimmed.slice(0, 80),
                    updatedAt: new Date().toISOString(),
                  },
                  ...prev,
                ];
              });
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, citations } : m
              )
            );
          },
          onDelta: (delta) => {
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
          },
        }
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Cross-library AI chat failed.'
      );
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t('globalTitle')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
          {t('globalSubtitle')}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        {/* Conversation History Sidebar */}
        <aside className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleNewChat}
            className="mb-3 w-full"
          >
            <Plus className="size-4" />
            <span>{t('newChat')}</span>
          </Button>

          <p className="mb-2 px-1 text-[11px] font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
            {t('conversations')}
          </p>

          <div className="max-h-72 space-y-1 overflow-y-auto lg:max-h-[520px]">
            {conversations.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-[var(--ink-secondary)]">
                {t('noConversations')}
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={cn(
                    'group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors',
                    activeConvId === conv.id
                      ? 'bg-[var(--bg-elevated)] font-medium text-[var(--accent-primary)] shadow-xs'
                      : 'text-[var(--ink-primary)] hover:bg-[var(--bg-elevated)]/60'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                  >
                    <MessageSquare className="size-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{conv.title}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    className="cursor-pointer rounded p-1 text-[var(--ink-secondary)] opacity-60 hover:text-[var(--badge-failed-fg)] hover:opacity-100"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Main Chat Studio */}
        <Card className="flex min-h-[540px] flex-col overflow-hidden">
          <CardContent className="flex flex-1 flex-col p-0">
            <div className="flex-1 overflow-y-auto p-5">
              {isLoadingMessages ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--ink-secondary)]">
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  <span>{t('streaming')}</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)]">
                    <Sparkles className="size-6" />
                  </div>
                  <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
                    {t('globalEmptyTitle')}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-[var(--ink-secondary)]">
                    {t('globalEmptyDesc')}
                  </p>
                </div>
              ) : (
                <ChatMessageList messages={messages} isStreaming={isStreaming} />
              )}

              {errorMessage && (
                <div
                  role="alert"
                  className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-failed-fg)]"
                >
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-3.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('globalInputPlaceholder')}
                disabled={isStreaming}
                className="h-10 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              />
              <Button type="submit" disabled={isStreaming || !input.trim()}>
                {isStreaming ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                <span>{t('send')}</span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
