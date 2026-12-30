import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  AppError,
  buildErrorEnvelope,
  errorResponse,
  handleApiError,
} from '@/lib/api/errors';

describe('standard API error envelope', () => {
  it('builds consistent error envelope with and without details', () => {
    expect(buildErrorEnvelope('NOT_FOUND', 'Book not found.')).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Book not found.',
      },
    });

    expect(
      buildErrorEnvelope('SSRF_BLOCKED', 'Private network blocked.', {
        field: 'url',
      })
    ).toEqual({
      error: {
        code: 'SSRF_BLOCKED',
        message: 'Private network blocked.',
        details: { field: 'url' },
      },
    });
  });

  it('maps AppError codes to expected default HTTP statuses', async () => {
    const err = new AppError('SERVICE_UNCONFIGURED', 'Missing Supabase keys.');
    expect(err.status).toBe(503);

    const res = errorResponse(err);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: {
        code: 'SERVICE_UNCONFIGURED',
        message: 'Missing Supabase keys.',
      },
    });
  });

  it('maps ZodError into 400 VALIDATION_ERROR with issue details', async () => {
    const schema = z.object({
      locale: z.enum(['zh', 'en']),
    });

    let caught: unknown;
    try {
      schema.parse({ locale: 'fr' });
    } catch (err) {
      caught = err;
    }

    const res = handleApiError(caught);
    expect(res.status).toBe(400);

    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(body.error.details?.issues)).toBe(true);
    expect(body.error.details.issues[0].path).toBe('locale');
  });

  it('maps unknown errors into 500 INTERNAL_ERROR', async () => {
    const res = handleApiError(new Error('Database connection dropped'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Database connection dropped',
      },
    });
  });
});
