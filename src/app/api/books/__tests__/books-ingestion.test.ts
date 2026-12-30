import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

const mockCreateSignedUploadUrl = vi.fn();
const mockCreateSignedUrls = vi.fn();
const mockInsert = vi.fn();
const mockSelect = vi.fn();
const mockSingle = vi.fn();

const mockSupabase = {
  storage: {
    from: vi.fn(() => ({
      createSignedUploadUrl: mockCreateSignedUploadUrl,
      createSignedUrls: mockCreateSignedUrls,
    })),
  },
  from: vi.fn(() => ({
    insert: mockInsert,
  })),
};

vi.mock('@/lib/supabase/server', () => ({
  requireAuthenticatedContext: vi.fn(async () => ({
    supabase: mockSupabase,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'owner@example.com',
    },
  })),
}));

import { POST as uploadUrlPost } from '@/app/api/books/upload-url/route';
import { POST as createBookPost } from '@/app/api/books/route';

function jsonRequest(url: string, body: unknown): NextRequest {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe('Books ingestion API (TC-ING-01, TC-ING-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateSignedUploadUrl.mockResolvedValue({
      data: {
        signedUrl: 'https://storage.supabase.co/upload/signed-token',
        token: 'tok-123',
      },
      error: null,
    });
    mockCreateSignedUrls.mockResolvedValue({ data: [], error: null });
    mockInsert.mockReturnValue({ select: mockSelect });
    mockSelect.mockReturnValue({ single: mockSingle });
  });

  it('TC-ING-01: returns 200 signed URL for 10 MB .epub, 400 UNSUPPORTED_FORMAT for .exe, 400 FILE_TOO_LARGE for 120 MB .pdf', async () => {
    const okRes = await uploadUrlPost(
      jsonRequest('http://localhost:3000/api/books/upload-url', {
        format: 'epub',
        fileSizeBytes: 10 * 1024 * 1024,
      })
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.uploadUrl).toContain('https://storage.supabase.co');
    expect(okBody.storagePath).toMatch(
      /^11111111-1111-4111-8111-111111111111\/[0-9a-f-]+\/original\.epub$/
    );

    const exeRes = await uploadUrlPost(
      jsonRequest('http://localhost:3000/api/books/upload-url', {
        format: 'exe',
        fileSizeBytes: 512_000,
      })
    );
    expect(exeRes.status).toBe(400);
    expect((await exeRes.json()).error.code).toBe('UNSUPPORTED_FORMAT');

    const hugeRes = await uploadUrlPost(
      jsonRequest('http://localhost:3000/api/books/upload-url', {
        format: 'pdf',
        fileSizeBytes: 120 * 1024 * 1024,
      })
    );
    expect(hugeRes.status).toBe(400);
    expect((await hugeRes.json()).error.code).toBe('FILE_TOO_LARGE');
  });

  it('TC-ING-02: POST /api/books persists book with index_status="none", index_progress=0 and zero embedding calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const bookId = '22222222-2222-4222-8222-222222222222';
    const storagePath = `11111111-1111-4111-8111-111111111111/${bookId}/original.epub`;

    mockSingle.mockResolvedValueOnce({
      data: {
        id: bookId,
        user_id: '11111111-1111-4111-8111-111111111111',
        title: 'Deep Work',
        author: 'Cal Newport',
        description: null,
        cover_path: null,
        format: 'epub',
        source_type: 'upload',
        source_external_id: null,
        storage_path: storagePath,
        file_size_bytes: 2_048_000,
        status: 'want',
        progress_pct: 0,
        last_locator: null,
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
        metadata: {},
        last_read_at: null,
        created_at: '2026-12-31T00:00:00Z',
      },
      error: null,
    });

    const res = await createBookPost(
      jsonRequest('http://localhost:3000/api/books', {
        id: bookId,
        title: 'Deep Work',
        author: 'Cal Newport',
        format: 'epub',
        storagePath,
        fileSizeBytes: 2_048_000,
      })
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.indexStatus).toBe('none');
    expect(body.indexProgress).toBe(0);
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        index_status: 'none',
        index_progress: 0,
        total_chunks: 0,
      })
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
