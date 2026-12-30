import { AppError } from '@/lib/api/errors';
import type { BookFormat } from '@/types/domain';

export const MAX_BOOK_FILE_BYTES = 104_857_600; // 100 MB
export const ALLOWED_BOOK_FORMATS = new Set<BookFormat>(['epub', 'pdf']);
export const ALLOWED_COVER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function detectFormatFromFilename(filename: string): BookFormat | null {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.epub')) return 'epub';
  if (lower.endsWith('.pdf')) return 'pdf';
  return null;
}

export function coverExtensionFromMime(mimeType: string): 'jpg' | 'png' | 'webp' {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

export function validateUploadRequest(input: {
  format?: unknown;
  filename?: unknown;
  fileSizeBytes?: unknown;
  hasCover?: unknown;
  coverContentType?: unknown;
}): {
  format: BookFormat;
  fileSizeBytes: number;
  hasCover: boolean;
  coverContentType: 'image/jpeg' | 'image/png' | 'image/webp' | undefined;
} {
  let rawFormat = typeof input.format === 'string' ? input.format.trim().toLowerCase() : '';
  if (!rawFormat && typeof input.filename === 'string') {
    const ext = input.filename.trim().toLowerCase().split('.').pop();
    rawFormat = ext ?? '';
  }

  if (rawFormat !== 'epub' && rawFormat !== 'pdf') {
    throw new AppError(
      'UNSUPPORTED_FORMAT',
      'Only DRM-free .epub and .pdf files are supported.',
      400,
      { field: 'format' }
    );
  }

  const fileSizeBytes = Number(input.fileSizeBytes);
  if (!Number.isInteger(fileSizeBytes) || fileSizeBytes <= 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'fileSizeBytes must be a positive integer.',
      400,
      { field: 'fileSizeBytes' }
    );
  }

  if (fileSizeBytes > MAX_BOOK_FILE_BYTES) {
    throw new AppError(
      'FILE_TOO_LARGE',
      'File exceeds the 100 MB maximum upload limit.',
      400,
      { field: 'fileSizeBytes', maxBytes: MAX_BOOK_FILE_BYTES }
    );
  }

  const hasCover = Boolean(input.hasCover);
  let coverContentType: 'image/jpeg' | 'image/png' | 'image/webp' | undefined;

  if (hasCover) {
    const mime =
      typeof input.coverContentType === 'string'
        ? input.coverContentType.trim().toLowerCase()
        : 'image/jpeg';

    if (!ALLOWED_COVER_MIME_TYPES.has(mime)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Cover image must be image/jpeg, image/png, or image/webp.',
        400,
        { field: 'coverContentType' }
      );
    }

    coverContentType = mime as 'image/jpeg' | 'image/png' | 'image/webp';
  }

  return {
    format: rawFormat,
    fileSizeBytes,
    hasCover,
    coverContentType,
  };
}
