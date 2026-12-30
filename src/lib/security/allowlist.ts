import { AppError } from '@/lib/api/errors';

/**
 * Parse a comma-separated email allowlist into normalized lowercase addresses.
 */
export function parseAllowedEmails(raw?: string | null): string[] {
  if (!raw) {
    return [];
  }

  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

/**
 * Check whether an authenticated user email is permitted by ALLOWED_EMAILS.
 * - Rejects missing/empty emails.
 * - When ALLOWED_EMAILS is configured (non-empty), enforces exact case-insensitive match.
 * - When ALLOWED_EMAILS is unset/empty, permits any non-empty authenticated email.
 */
export function isEmailAllowed(
  email?: string | null,
  rawAllowlist: string | undefined = process.env.ALLOWED_EMAILS
): boolean {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) {
    return false;
  }

  const allowedList = parseAllowedEmails(rawAllowlist);
  if (allowedList.length === 0) {
    return true;
  }

  return allowedList.includes(normalizedEmail);
}

/**
 * Throws AppError('FORBIDDEN', ..., 403) when the user email is not allowlisted.
 */
export function assertEmailAllowed(
  email?: string | null,
  rawAllowlist: string | undefined = process.env.ALLOWED_EMAILS
): void {
  if (!isEmailAllowed(email, rawAllowlist)) {
    throw new AppError(
      'FORBIDDEN',
      'This account is not permitted to access this private library.',
      403
    );
  }
}
