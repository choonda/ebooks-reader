'use client';

import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  FileUp,
  Loader2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { extractClientBookMetadata } from '@/lib/books/client-extract';
import {
  downloadDriveFileAsFile,
  getGoogleDrivePublicConfig,
  pickGoogleDriveBook,
} from '@/lib/books/google-drive';
import {
  detectFormatFromFilename,
  MAX_BOOK_FILE_BYTES,
} from '@/lib/books/upload-validation';
import { cn } from '@/lib/utils';
import type { Book, Locale } from '@/types/domain';

interface UploadDropzoneProps {
  supabaseConfigured: boolean;
  onUploaded: (book: Book) => void;
}

type UploadStage =
  | 'idle'
  | 'picking_drive'
  | 'downloading_drive'
  | 'extracting'
  | 'signing'
  | 'uploading'
  | 'saving';

export function UploadDropzone({
  supabaseConfigured,
  onUploaded,
}: UploadDropzoneProps) {
  const t = useTranslations('library.upload');
  const locale = useLocale() as Locale;
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = React.useState(false);
  const [stage, setStage] = React.useState<UploadStage>('idle');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const isBusy = stage !== 'idle';

  const processFile = async (
    file: File,
    extraMetadata: Record<string, unknown> = {}
  ) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const format = detectFormatFromFilename(file.name);
    if (!format) {
      setErrorMessage(t('errorUnsupported'));
      return;
    }

    if (file.size <= 0 || file.size > MAX_BOOK_FILE_BYTES) {
      setErrorMessage(t('errorTooLarge'));
      return;
    }

    if (!supabaseConfigured) {
      setErrorMessage(t('errorUnconfigured'));
      return;
    }

    try {
      setStage('extracting');
      const extracted = await extractClientBookMetadata(file, format);

      setStage('signing');
      const signRes = await fetch('/api/books/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          fileSizeBytes: file.size,
          hasCover: Boolean(extracted.coverBlob && extracted.coverContentType),
          coverContentType: extracted.coverContentType ?? undefined,
        }),
      });

      const signPayload = await signRes.json();
      if (!signRes.ok) {
        throw new Error(signPayload?.error?.message ?? t('errorGeneric'));
      }

      setStage('uploading');
      const bookMime =
        format === 'epub' ? 'application/epub+zip' : 'application/pdf';
      const uploadRes = await fetch(signPayload.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': bookMime },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error(t('errorGeneric'));
      }

      let persistedCoverPath: string | null = null;
      if (
        extracted.coverBlob &&
        extracted.coverContentType &&
        signPayload.coverUploadUrl &&
        signPayload.coverPath
      ) {
        const coverRes = await fetch(signPayload.coverUploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': extracted.coverContentType },
          body: extracted.coverBlob,
        });
        if (coverRes.ok) {
          persistedCoverPath = signPayload.coverPath;
        }
      }

      setStage('saving');
      const createRes = await fetch('/api/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: signPayload.bookId,
          title: extracted.title,
          author: extracted.author,
          description: extracted.description,
          coverPath: persistedCoverPath,
          format,
          sourceType: 'upload',
          storagePath: signPayload.storagePath,
          fileSizeBytes: file.size,
          metadata: extraMetadata,
        }),
      });

      const createdBook = await createRes.json();
      if (!createRes.ok) {
        throw new Error(createdBook?.error?.message ?? t('errorGeneric'));
      }

      setSuccessMessage(t('success', { title: createdBook.title }));
      onUploaded(createdBook as Book);
    } catch (err) {
      setErrorMessage(
        err instanceof Error && err.message ? err.message : t('errorGeneric')
      );
    } finally {
      setStage('idle');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  const handleGoogleDrivePick = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!supabaseConfigured) {
      setErrorMessage(t('errorUnconfigured'));
      return;
    }

    const driveConfig = getGoogleDrivePublicConfig();
    if (!driveConfig) {
      setErrorMessage(t('errorDriveUnconfigured'));
      return;
    }

    try {
      setStage('picking_drive');
      const picked = await pickGoogleDriveBook({
        config: driveConfig,
        locale,
      });

      if (!picked) {
        setStage('idle');
        return;
      }

      setStage('downloading_drive');
      const downloaded = await downloadDriveFileAsFile(
        picked.doc,
        picked.accessToken
      );

      await processFile(downloaded.file, {
        importedFrom: 'google_drive',
        driveFileId: downloaded.driveFileId,
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'DRIVE_CANCELLED') {
        setStage('idle');
        return;
      }
      if (code === 'DRIVE_UNSUPPORTED_FORMAT') {
        setErrorMessage(t('errorUnsupported'));
      } else if (code === 'DRIVE_FILE_TOO_LARGE') {
        setErrorMessage(t('errorTooLarge'));
      } else if (code === 'DRIVE_AUTH_FAILED') {
        setErrorMessage(t('errorDriveAuthFailed'));
      } else {
        setErrorMessage(t('errorDriveDownloadFailed'));
      }
      setStage('idle');
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isBusy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const stageLabel =
    stage === 'picking_drive'
      ? t('stagePickingDrive')
      : stage === 'downloading_drive'
        ? t('stageDownloadingDrive')
        : stage === 'extracting'
          ? t('stageExtracting')
          : stage === 'signing'
            ? t('stageSigning')
            : stage === 'uploading'
              ? t('stageUploading')
              : stage === 'saving'
                ? t('stageSaving')
                : null;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isBusy) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
          isDragging
            ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/50'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".epub,.pdf,application/epub+zip,application/pdf"
          className="hidden"
          onChange={handleFileChange}
          disabled={isBusy}
        />

        <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--accent-primary)]">
          {isBusy ? (
            <Loader2 className="size-6 animate-spin" />
          ) : (
            <FileUp className="size-6" />
          )}
        </div>

        <p className="font-serif text-base font-semibold text-[var(--ink-primary)]">
          {stageLabel ?? t('dropTitle')}
        </p>
        <p className="mt-1 max-w-lg text-xs leading-relaxed text-[var(--ink-secondary)]">
          {t('dropSubtitle')}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => inputRef.current?.click()}
          >
            <FileUp className="size-3.5" />
            <span>{t('selectFile')}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => void handleGoogleDrivePick()}
          >
            <CloudDownload className="size-3.5" />
            <span>{t('pickFromDrive')}</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-failed-fg)]"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-[var(--badge-ready-fg)]/20 bg-[var(--badge-ready-bg)] px-3.5 py-2.5 text-xs text-[var(--badge-ready-fg)]"
        >
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}
    </div>
  );
}
