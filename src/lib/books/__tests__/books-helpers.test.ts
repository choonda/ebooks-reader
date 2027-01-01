import { describe, expect, it, vi } from 'vitest';
import {
  coverExtensionFromMime,
  detectFormatFromFilename,
  validateUploadRequest,
} from '@/lib/books/upload-validation';
import { mapBookRow, resolveCoverUrls, type BookRow } from '@/lib/books/mapper';
import { normalizeLocale } from '@/lib/i18n/config';
import { formatLocalDate } from '@/lib/stats/aggregate';
import { extractChunksFromPdfPages } from '@/lib/reader/pdf-extractor';
import { cn } from '@/lib/utils';

describe('Core helper coverage (upload validation, book mapper, i18n, utils, pdf pages)', () => {
  it('validates filenames, cover MIME types, and upload constraints', () => {
    expect(detectFormatFromFilename('book.EPUB')).toBe('epub');
    expect(detectFormatFromFilename('paper.pdf')).toBe('pdf');
    expect(detectFormatFromFilename('malware.exe')).toBeNull();

    expect(coverExtensionFromMime('image/png')).toBe('png');
    expect(coverExtensionFromMime('image/webp')).toBe('webp');
    expect(coverExtensionFromMime('image/jpeg')).toBe('jpg');

    const withCover = validateUploadRequest({
      filename: 'novel.epub',
      fileSizeBytes: 1024,
      hasCover: true,
      coverContentType: 'image/png',
    });
    expect(withCover).toMatchObject({
      format: 'epub',
      hasCover: true,
      coverContentType: 'image/png',
    });

    expect(() =>
      validateUploadRequest({
        format: 'epub',
        fileSizeBytes: 1024,
        hasCover: true,
        coverContentType: 'image/gif',
      })
    ).toThrowError(/image\/jpeg/);

    expect(() =>
      validateUploadRequest({ format: 'epub', fileSizeBytes: 0 })
    ).toThrowError(/positive integer/);
  });

  it('resolves storage-backed and external cover URLs on Book rows', async () => {
    const rows: BookRow[] = [
      {
        id: 'b1',
        user_id: 'u1',
        title: 'Book One',
        author: 'Author A',
        description: null,
        cover_path: 'u1/b1/cover.jpg',
        format: 'epub',
        source_type: 'upload',
        source_external_id: null,
        storage_path: 'u1/b1/original.epub',
        file_size_bytes: 1000,
        status: 'reading',
        progress_pct: 0.5,
        last_locator: null,
        index_status: 'ready',
        index_progress: 100,
        total_chunks: 10,
        metadata: {},
        last_read_at: null,
        created_at: '2027-01-01T00:00:00Z',
      },
      {
        id: 'b2',
        user_id: 'u1',
        title: 'Book Two',
        author: 'Author B',
        description: null,
        cover_path: 'https://covers.openlibrary.org/b/id/123-M.jpg',
        format: 'pdf',
        source_type: 'opds',
        source_external_id: null,
        storage_path: 'u1/b2/original.pdf',
        file_size_bytes: 2000,
        status: 'want',
        progress_pct: 0,
        last_locator: null,
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
        metadata: null,
        last_read_at: null,
        created_at: '2027-01-01T00:00:00Z',
      },
    ];

    expect(mapBookRow(rows[1]).coverUrl).toBe(
      'https://covers.openlibrary.org/b/id/123-M.jpg'
    );

    const mockSupabase = {
      storage: {
        from: vi.fn(() => ({
          createSignedUrls: vi.fn(async () => ({
            data: [{ path: 'u1/b1/cover.jpg', signedUrl: 'https://signed.example/cover.jpg' }],
          })),
        })),
      },
    };

    const resolved = await resolveCoverUrls(mockSupabase as never, rows);
    expect(resolved[0].coverUrl).toBe('https://signed.example/cover.jpg');
    expect(resolved[1].coverUrl).toBe('https://covers.openlibrary.org/b/id/123-M.jpg');
  });

  it('normalizes locales, formats local dates, merges classes, and chunks non-empty PDF pages', () => {
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('zh-CN')).toBe('zh');
    expect(normalizeLocale('fr')).toBe('zh');
    expect(normalizeLocale(undefined)).toBe('zh');

    expect(formatLocalDate(new Date(2027, 0, 5))).toBe('2027-01-05');
    expect(cn('px-2', false && 'hidden', 'px-4')).toBe('px-4');

    const pdf = extractChunksFromPdfPages([
      { page: 1, text: 'First page editorial prose for testing. '.repeat(20) },
      { page: 2, text: 'Second page editorial prose for testing. '.repeat(20) },
    ]);
    expect(pdf.isScannedPdf).toBe(false);
    expect(pdf.chunks.length).toBeGreaterThanOrEqual(2);
    expect(pdf.chunks[0].locator.type).toBe('pdf');
    expect(pdf.chunks[0].locator.page).toBe(1);
  });
});
