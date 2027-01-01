import { describe, expect, it, vi } from 'vitest';
import {
  buildDriveMediaDownloadUrl,
  detectFormatFromDriveDoc,
  downloadDriveFileAsFile,
  extractGoogleAppIdFromClientId,
  getGoogleDrivePublicConfig,
  normalizePickedDriveFilename,
  validatePickedDriveDoc,
} from '@/lib/books/google-drive';
import { MAX_BOOK_FILE_BYTES } from '@/lib/books/upload-validation';

describe('Google Drive Picker client helpers', () => {
  it('extracts Google Cloud project App ID from standard OAuth Client ID', () => {
    expect(
      extractGoogleAppIdFromClientId(
        '123456789012-abcdef123456.apps.googleusercontent.com'
      )
    ).toBe('123456789012');
    expect(extractGoogleAppIdFromClientId('not-numeric-prefix')).toBeNull();
  });

  it('parses public Google Drive Picker config and derives appId automatically', () => {
    expect(getGoogleDrivePublicConfig({ clientId: '', apiKey: '' })).toBeNull();

    const cfg = getGoogleDrivePublicConfig({
      clientId: '987654321-xyz.apps.googleusercontent.com',
      apiKey: 'AIzaSyExampleKey',
    });
    expect(cfg).toEqual({
      clientId: '987654321-xyz.apps.googleusercontent.com',
      apiKey: 'AIzaSyExampleKey',
      appId: '987654321',
    });
  });

  it('detects and normalizes EPUB/PDF formats from filename or MIME type', () => {
    expect(
      detectFormatFromDriveDoc({ id: '1', name: 'Deep Work.epub' })
    ).toBe('epub');
    expect(
      detectFormatFromDriveDoc({
        id: '2',
        name: 'Scanned Notes without extension',
        mimeType: 'application/pdf',
      })
    ).toBe('pdf');
    expect(
      detectFormatFromDriveDoc({
        id: '3',
        name: 'Budget.xlsx',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
    ).toBeNull();

    expect(normalizePickedDriveFilename('Chip War', 'epub')).toBe('Chip War.epub');
    expect(normalizePickedDriveFilename('Chip War.PDF', 'pdf')).toBe('Chip War.PDF');
  });

  it('rejects unsupported types and files exceeding 100 MB before downloading', () => {
    expect(
      validatePickedDriveDoc({ id: '1', name: 'notes.docx', mimeType: 'text/plain' })
    ).toEqual({ ok: false, reason: 'unsupported' });

    expect(
      validatePickedDriveDoc({
        id: '2',
        name: 'huge.pdf',
        mimeType: 'application/pdf',
        sizeBytes: MAX_BOOK_FILE_BYTES + 1,
      })
    ).toEqual({ ok: false, reason: 'too_large' });

    expect(
      validatePickedDriveDoc({
        id: '3',
        name: 'System Design',
        mimeType: 'application/epub+zip',
        sizeBytes: 2_000_000,
      })
    ).toEqual({ ok: true, format: 'epub', filename: 'System Design.epub' });
  });

  it('downloads Drive media with Bearer auth and returns a normalized File', async () => {
    expect(buildDriveMediaDownloadUrl('file/id?1')).toBe(
      'https://www.googleapis.com/drive/v3/files/file%2Fid%3F1?alt=media'
    );

    const mockFetch = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined;
      expect(headers?.Authorization).toBe('Bearer test-drive-token');
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }) as unknown as typeof fetch;

    const result = await downloadDriveFileAsFile(
      { id: 'abc123', name: 'AI Engineering', mimeType: 'application/pdf' },
      'test-drive-token',
      mockFetch
    );

    expect(result.driveFileId).toBe('abc123');
    expect(result.format).toBe('pdf');
    expect(result.file.name).toBe('AI Engineering.pdf');
    expect(result.file.size).toBe(4);
    expect(result.file.type).toBe('application/pdf');
  });

  it('surfaces DRIVE_AUTH_FAILED on 401/403 Drive responses', async () => {
    const mockFetch = vi.fn(
      async () => new Response('Forbidden', { status: 403 })
    ) as unknown as typeof fetch;

    await expect(
      downloadDriveFileAsFile(
        { id: 'abc123', name: 'book.epub', mimeType: 'application/epub+zip' },
        'expired-token',
        mockFetch
      )
    ).rejects.toThrow('DRIVE_AUTH_FAILED');
  });
});
