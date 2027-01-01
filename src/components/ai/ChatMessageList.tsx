'use client';

import * as React from 'react';
import { Sparkles, User } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CitationChip } from '@/components/ai/CitationChip';
import { parseCitationSegments } from '@/lib/ai/citations';
import { cn } from '@/lib/utils';
import type { AiMessage, CitationItem } from '@/types/domain';

interface ChatMessageListProps {
  messages: AiMessage[];
  isStreaming?: boolean;
  onSelectCitation?: (citation: CitationItem) => void;
}

export function ChatMessageList({
  messages,
  isStreaming = false,
  onSelectCitation,
}: ChatMessageListProps) {
  const t = useTranslations('ai');
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isStreaming]);

  return (
    <div className="space-y-4">
      {messages.map((msg) => {
        const isUser = msg.role === 'user';
        const segments = isUser
          ? [{ type: 'text' as const, text: msg.content }]
          : parseCitationSegments(msg.content, msg.citations);

        return (
          <div
            key={msg.id}
            className={cn(
              'flex gap-2.5',
              isUser ? 'justify-end' : 'justify-start'
            )}
          >
            {!isUser && (
              <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--accent-primary)] border border-[var(--border-subtle)]">
                <Sparkles className="size-3.5" />
              </div>
            )}

            <div
              className={cn(
                'max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                isUser
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-primary)]'
              )}
            >
              <div className="whitespace-pre-wrap break-words">
                {segments.map((seg, idx) =>
                  seg.type === 'text' ? (
                    <React.Fragment key={idx}>{seg.text}</React.Fragment>
                  ) : (
                    <CitationChip
                      key={`${seg.citation.id}-${idx}`}
                      citation={seg.citation}
                      displayIndex={seg.displayIndex}
                      onSelect={onSelectCitation}
                    />
                  )
                )}
              </div>

              {!isUser && msg.citations.length > 0 && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-2">
                  <p className="mb-1.5 text-[10px] font-semibold tracking-wide uppercase text-[var(--ink-secondary)]">
                    {t('sourcesLabel')} ({msg.citations.length})
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {msg.citations.slice(0, 6).map((citation, idx) => (
                      <CitationChip
                        key={`src-${citation.id}`}
                        citation={citation}
                        displayIndex={idx + 1}
                        onSelect={onSelectCitation}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {isUser && (
              <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-subtle)]">
                <User className="size-3.5" />
              </div>
            )}
          </div>
        );
      })}

      {isStreaming && (
        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <Sparkles className="size-3.5 animate-pulse text-[var(--accent-primary)]" />
          <span>{t('streaming')}</span>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
