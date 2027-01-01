import { describe, expect, it } from 'vitest';
import {
  buildReaderJumpUrl,
  decodeLocator,
  encodeLocator,
  parseLocator,
} from '@/lib/reader/locator';
import type { Locator } from '@/types/domain';

describe('Locator codec (TC-RDR-01)', () => {
  it('round-trips EPUB CFI locators with CJK chapter titles and quotes', () => {
    const epubLocator: Locator = {
      type: 'epub',
      cfi: 'epubcfi(/6/14!/4/2/1:0)',
      page: null,
      chapterTitle: '第三章：深度工作',
      quote: '深度工作的能力正变得越来越稀缺。',
    };

    const encoded = encodeLocator(epubLocator);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);

    const decoded = decodeLocator(encoded);
    expect(decoded).toEqual(epubLocator);
  });

  it('round-trips PDF page locators cleanly', () => {
    const pdfLocator: Locator = {
      type: 'pdf',
      cfi: null,
      page: 42,
      chapterTitle: 'Page 42 / 320',
      quote: 'Attention residue reduces cognitive capacity.',
    };

    const url = buildReaderJumpUrl('book-uuid-123', pdfLocator);
    expect(url.startsWith('/read/book-uuid-123?jump=')).toBe(true);

    const token = new URL(`http://localhost${url}`).searchParams.get('jump');
    expect(decodeLocator(token)).toEqual(pdfLocator);
  });

  it('rejects malformed tokens, invalid JSON, and missing format coordinates', () => {
    expect(decodeLocator(null)).toBeNull();
    expect(decodeLocator('')).toBeNull();
    expect(decodeLocator('!!!not-base64url!!!')).toBeNull();
    expect(decodeLocator('{bad-json')).toBeNull();

    // Missing cfi for epub
    expect(parseLocator({ type: 'epub', cfi: null })).toBeNull();
    // Missing or invalid page for pdf
    expect(parseLocator({ type: 'pdf', page: 0 })).toBeNull();
    expect(parseLocator({ type: 'pdf', page: null })).toBeNull();
    // Unsupported type
    expect(parseLocator({ type: 'mobi', page: 1 })).toBeNull();
  });
});
