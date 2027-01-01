import { locatorSchema } from '@/lib/api/schemas';
import type { Locator } from '@/types/domain';

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64url');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(input, 'base64url'));
  }
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Validates and normalizes a Locator object (EPUB CFI or PDF page).
 * Returns null if malformed or missing required format-specific coordinates.
 */
export function parseLocator(raw: unknown): Locator | null {
  const parsed = locatorSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }

  const data = parsed.data;
  if (data.type === 'epub') {
    const cfi = data.cfi?.trim() || null;
    if (!cfi) {
      return null;
    }
    return {
      type: 'epub',
      cfi,
      page: null,
      chapterTitle: data.chapterTitle?.trim() || null,
      quote: data.quote?.trim() || null,
    };
  }

  if (data.type === 'pdf') {
    const page = typeof data.page === 'number' && Number.isInteger(data.page) && data.page >= 1
      ? data.page
      : null;
    if (!page) {
      return null;
    }
    return {
      type: 'pdf',
      cfi: null,
      page,
      chapterTitle: data.chapterTitle?.trim() || null,
      quote: data.quote?.trim() || null,
    };
  }

  return null;
}

/**
 * Encodes a Locator into a compact UTF-8 URL-safe base64url token suitable for `?jump=<token>`.
 */
export function encodeLocator(locator: Locator): string {
  const normalized = parseLocator(locator);
  if (!normalized) {
    throw new Error('Cannot encode an invalid Locator.');
  }

  const json = JSON.stringify(normalized);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

/**
 * Decodes a `?jump=` query token (base64url JSON or raw JSON string) back into a validated Locator.
 * Returns null when malformed.
 */
export function decodeLocator(token: string | null | undefined): Locator | null {
  if (!token || !token.trim()) {
    return null;
  }

  const trimmed = token.trim();

  // Accept raw JSON string fallback if passed directly
  if (trimmed.startsWith('{')) {
    try {
      return parseLocator(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }

  // Strictly validate base64url alphabet
  if (!/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return null;
  }

  try {
    const bytes = base64UrlToBytes(trimmed);
    const json = new TextDecoder().decode(bytes);
    return parseLocator(JSON.parse(json));
  } catch {
    return null;
  }
}

export function buildReaderJumpUrl(bookId: string, locator: Locator): string {
  const encoded = encodeLocator(locator);
  return `/read/${bookId}?jump=${encodeURIComponent(encoded)}`;
}
