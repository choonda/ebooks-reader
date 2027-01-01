'use client';

import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { ChunkPayload } from '@/lib/reader/chunker';
import { extractEpubChunksFromUrl } from '@/lib/reader/epub-extractor';
import { extractPdfChunksFromUrl } from '@/lib/reader/pdf-extractor';
import type { Book, IndexStatus } from '@/types/domain';

const BATCH_SIZE = 20;
const MAX_429_RETRIES = 4;

interface IndexProgressModalProps {
  book: Book | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProgressUpdated: (update: {
    bookId: string;
    indexStatus: IndexStatus;
    indexProgress: number;
    totalChunks?: number;
  }) => void;
}

type IndexingPhase =
  | 'idle'
  | 'downloading'
  | 'extracting'
  | 'embedding'
  | 'paused'
  | 'done'
  | 'scanned_pdf'
  | 'error';

export function IndexProgressModal({
  book,
  open,
  onOpenChange,
  onProgressUpdated,
}: IndexProgressModalProps) {
  const t = useTranslations('ai');

  const [phase, setPhase] = React.useState<IndexingPhase>('idle');
  const [extractProgress, setExtractProgress] = React.useState({ current: 0, total: 0 });
  const [embedProgress, setEmbedProgress] = React.useState({ done: 0, total: 0, percent: 0 });
  const [rateLimitAttempt, setRateLimitAttempt] = React.useState<number | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const chunksCacheRef = React.useRef<ChunkPayload[]>([]);
  const nextBatchIndexRef = React.useRef(0);
  const pauseRequestedRef = React.useRef(false);

  React.useEffect(() => {
    if (open && book) {
      setPhase(book.indexStatus === 'ready' ? 'done' : 'idle');
      setEmbedProgress({
        done: book.indexStatus === 'ready' ? book.totalChunks : 0,
        total: book.totalChunks,
        percent: book.indexProgress,
      });
      setRateLimitAttempt(null);
      setErrorMessage(null);
      chunksCacheRef.current = [];
      nextBatchIndexRef.current = 0;
      pauseRequestedRef.current = false;
    }
  }, [open, book]);

  if (!book) return null;

  const uploadBatches = async (chunks: ChunkPayload[], startBatchIdx: number) => {
    const totalChunks = chunks.length;
    const totalBatches = Math.ceil(totalChunks / BATCH_SIZE);
    setPhase('embedding');

    for (let batchIdx = startBatchIdx; batchIdx < totalBatches; batchIdx++) {
      if (pauseRequestedRef.current) {
        nextBatchIndexRef.current = batchIdx;
        setPhase('paused');
        return;
      }

      const slice = chunks.slice(batchIdx * BATCH_SIZE, (batchIdx + 1) * BATCH_SIZE);
      const isFinalBatch = batchIdx === totalBatches - 1;

      let attempt = 0;
      let batchSuccess = false;

      while (!batchSuccess) {
        const res = await fetch(`/api/books/${book.id}/index`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            totalChunks,
            isFinalBatch,
            chunks: slice,
          }),
        });

        if (res.status === 429 && attempt < MAX_429_RETRIES) {
          attempt += 1;
          setRateLimitAttempt(attempt);
          const backoffMs = 1500 * Math.pow(2, attempt - 1);
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
          if (pauseRequestedRef.current) {
            nextBatchIndexRef.current = batchIdx;
            setRateLimitAttempt(null);
            setPhase('paused');
            return;
          }
          continue;
        }

        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload?.error?.message ?? 'Batch indexing failed.');
        }

        setRateLimitAttempt(null);
        batchSuccess = true;
        nextBatchIndexRef.current = batchIdx + 1;

        const doneCount = Math.min(totalChunks, (batchIdx + 1) * BATCH_SIZE);
        const pct = Number(payload.indexProgress ?? Math.round((doneCount / totalChunks) * 100));
        setEmbedProgress({ done: doneCount, total: totalChunks, percent: pct });

        onProgressUpdated({
          bookId: book.id,
          indexStatus: payload.indexStatus as IndexStatus,
          indexProgress: pct,
          totalChunks,
        });
      }

      // Gentle pacing between batches to stay friendly with free-tier RPM limits
      if (!isFinalBatch) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    setPhase('done');
  };

  const startIndexing = async () => {
    setErrorMessage(null);
    setRateLimitAttempt(null);
    pauseRequestedRef.current = false;

    try {
      // Resume directly if chunks were already extracted in this session
      if (chunksCacheRef.current.length > 0 && nextBatchIndexRef.current > 0) {
        await uploadBatches(chunksCacheRef.current, nextBatchIndexRef.current);
        return;
      }

      setPhase('downloading');
      const dlRes = await fetch(`/api/books/${book.id}/download-url`);
      const dlPayload = await dlRes.json();
      if (!dlRes.ok || !dlPayload.downloadUrl) {
        throw new Error(dlPayload?.error?.message ?? 'Failed to fetch book download URL.');
      }

      setPhase('extracting');
      let chunks: ChunkPayload[] = [];

      if (book.format === 'epub') {
        const res = await extractEpubChunksFromUrl(
          dlPayload.downloadUrl,
          (current, total) => setExtractProgress({ current, total })
        );
        chunks = res.chunks;
      } else {
        const res = await extractPdfChunksFromUrl(
          dlPayload.downloadUrl,
          (current, total) => setExtractProgress({ current, total })
        );
        if (res.isScannedPdf) {
          // TC-AI-05: Non-destructive warning without calling /api/books/{id}/index
          setPhase('scanned_pdf');
          return;
        }
        chunks = res.chunks;
      }

      if (chunks.length === 0) {
        setPhase('scanned_pdf');
        return;
      }

      chunksCacheRef.current = chunks;
      nextBatchIndexRef.current = 0;
      setEmbedProgress({ done: 0, total: chunks.length, percent: 0 });
      await uploadBatches(chunks, 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Indexing encountered an error.'
      );
      setPhase('error');
    }
  };

  const handleReset = async () => {
    setErrorMessage(null);
    const res = await fetch(`/api/books/${book.id}/index`, { method: 'DELETE' });
    if (res.ok) {
      chunksCacheRef.current = [];
      nextBatchIndexRef.current = 0;
      setEmbedProgress({ done: 0, total: 0, percent: 0 });
      setPhase('idle');
      onProgressUpdated({
        bookId: book.id,
        indexStatus: 'none',
        indexProgress: 0,
        totalChunks: 0,
      });
    }
  };

  const isRunning =
    phase === 'downloading' || phase === 'extracting' || phase === 'embedding';

  return (
    <Dialog open={open} onOpenChange={(next) => !isRunning && onOpenChange(next)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5 text-[var(--accent-primary)]" />
            <span>{t('indexModalTitle')}</span>
          </DialogTitle>
          <DialogDescription>
            {book.title} — {t('indexModalSubtitle')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Progress Bar */}
          {(phase === 'embedding' || phase === 'paused' || phase === 'done') && (
            <div className="space-y-2">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                  style={{ width: `${embedProgress.percent}%` }}
                />
              </div>
              <p className="text-xs text-[var(--ink-secondary)]">
                {phase === 'done'
                  ? t('indexStageDone', { total: embedProgress.total })
                  : phase === 'paused'
                    ? t('indexPaused')
                    : t('indexStageEmbed', {
                        done: embedProgress.done,
                        total: embedProgress.total,
                        percent: embedProgress.percent,
                      })}
              </p>
            </div>
          )}

          {phase === 'downloading' && (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" />
              <span>{t('indexStageDownload')}</span>
            </div>
          )}

          {phase === 'extracting' && (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" />
              <span>
                {t('indexStageExtract', {
                  current: extractProgress.current,
                  total: extractProgress.total,
                })}
              </span>
            </div>
          )}

          {rateLimitAttempt !== null && (
            <div className="rounded-lg border border-[var(--hl-amber-border)]/40 bg-[var(--badge-indexing-bg)] px-3 py-2 text-xs text-[var(--badge-indexing-fg)]">
              {t('indexRateLimited', { attempt: rateLimitAttempt })}
            </div>
          )}

          {phase === 'scanned_pdf' && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[var(--hl-amber-border)]/40 bg-[var(--badge-indexing-bg)] p-3 text-xs leading-relaxed text-[var(--badge-indexing-fg)]"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{t('indexScannedPdfWarning')}</span>
            </div>
          )}

          {phase === 'done' && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--badge-ready-fg)]/20 bg-[var(--badge-ready-bg)] p-3 text-xs text-[var(--badge-ready-fg)]">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{t('indexStageDone', { total: embedProgress.total })}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] p-3 text-xs text-[var(--badge-failed-fg)]"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        <DialogFooter className="flex-wrap gap-2">
          {(book.indexStatus !== 'none' || phase === 'done' || phase === 'paused') &&
            !isRunning && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleReset()}
              >
                <RotateCcw className="size-3.5" />
                <span>{t('resetIndex')}</span>
              </Button>
            )}

          {isRunning ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                pauseRequestedRef.current = true;
              }}
            >
              <Pause className="size-4" />
              <span>{t('indexPause')}</span>
            </Button>
          ) : phase === 'paused' ? (
            <Button type="button" onClick={() => void startIndexing()}>
              <Play className="size-4" />
              <span>{t('indexResume')}</span>
            </Button>
          ) : phase !== 'scanned_pdf' ? (
            <Button type="button" onClick={() => void startIndexing()}>
              <Sparkles className="size-4" />
              <span>
                {phase === 'done' ? t('reindex') : t('indexStart')}
              </span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="ghost"
            disabled={isRunning}
            onClick={() => onOpenChange(false)}
          >
            {t('indexClose')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
