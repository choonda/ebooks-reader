import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNSUPPORTED_FORMAT'
  | 'FILE_TOO_LARGE'
  | 'SSRF_BLOCKED'
  | 'EMPTY_TEXT_LAYER'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'UPSTREAM_RATE_LIMIT'
  | 'UPSTREAM_ERROR'
  | 'SERVICE_UNCONFIGURED'
  | 'INTERNAL_ERROR';

export const DEFAULT_STATUS_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNSUPPORTED_FORMAT: 400,
  FILE_TOO_LARGE: 400,
  SSRF_BLOCKED: 400,
  EMPTY_TEXT_LAYER: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UPSTREAM_RATE_LIMIT: 429,
  UPSTREAM_ERROR: 502,
  SERVICE_UNCONFIGURED: 503,
  INTERNAL_ERROR: 500,
};

export interface ErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    status?: number,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status ?? DEFAULT_STATUS_BY_CODE[code];
    this.details = details;
  }
}

export function buildErrorEnvelope(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>
): ErrorEnvelope {
  return {
    error: {
      code,
      message,
      ...(details && Object.keys(details).length > 0 ? { details } : {}),
    },
  };
}

export function errorResponse(err: AppError): NextResponse<ErrorEnvelope> {
  return NextResponse.json(
    buildErrorEnvelope(err.code, err.message, err.details),
    { status: err.status }
  );
}

export function handleApiError(err: unknown): NextResponse<ErrorEnvelope> {
  if (err instanceof AppError) {
    return errorResponse(err);
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    return NextResponse.json(
      buildErrorEnvelope(
        'VALIDATION_ERROR',
        firstIssue?.message ?? 'Invalid request payload.',
        {
          issues: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        }
      ),
      { status: 400 }
    );
  }

  const message =
    err instanceof Error && err.message
      ? err.message
      : 'An unexpected server error occurred.';

  return NextResponse.json(buildErrorEnvelope('INTERNAL_ERROR', message), {
    status: 500,
  });
}
