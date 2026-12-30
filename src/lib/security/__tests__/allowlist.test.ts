import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/api/errors';
import {
  assertEmailAllowed,
  isEmailAllowed,
  parseAllowedEmails,
} from '@/lib/security/allowlist';

describe('allowlist security guard (TC-AUTH-02)', () => {
  it('parses comma-separated allowlist entries with trimming and lowercase normalization', () => {
    expect(parseAllowedEmails(' Owner@Example.com , reader@TEST.org , ')).toEqual([
      'owner@example.com',
      'reader@test.org',
    ]);
    expect(parseAllowedEmails('')).toEqual([]);
    expect(parseAllowedEmails(undefined)).toEqual([]);
  });

  it('rejects intruder@example.com with 403 FORBIDDEN when ALLOWED_EMAILS=owner@example.com', () => {
    expect(isEmailAllowed('intruder@example.com', 'owner@example.com')).toBe(false);

    try {
      assertEmailAllowed('intruder@example.com', 'owner@example.com');
      expect.unreachable('Expected assertEmailAllowed to throw AppError');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      const appErr = err as AppError;
      expect(appErr.status).toBe(403);
      expect(appErr.code).toBe('FORBIDDEN');
    }
  });

  it('permits matching emails regardless of casing or surrounding whitespace', () => {
    expect(
      isEmailAllowed('  OWNER@Example.COM ', 'friend@example.com, owner@example.com')
    ).toBe(true);
    expect(() =>
      assertEmailAllowed('OWNER@example.com', 'owner@example.com')
    ).not.toThrow();
  });

  it('rejects missing or empty email addresses even when allowlist is unset', () => {
    expect(isEmailAllowed(null, '')).toBe(false);
    expect(isEmailAllowed(undefined, undefined)).toBe(false);
    expect(isEmailAllowed('   ', '')).toBe(false);
  });

  it('permits any non-empty email when ALLOWED_EMAILS is unset or blank', () => {
    expect(isEmailAllowed('anyone@example.com', '')).toBe(true);
    expect(isEmailAllowed('anyone@example.com', '   ')).toBe(true);
  });
});
