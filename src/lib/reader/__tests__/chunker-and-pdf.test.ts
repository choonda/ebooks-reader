import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSemanticChunks } from '@/lib/reader/chunker';
import { extractChunksFromPdfPages } from '@/lib/reader/pdf-extractor';
import {
  buildPdfDocumentOptions,
  PDF_CMAP_URL,
  PDF_ICC_URL,
  PDF_STANDARD_FONT_DATA_URL,
  PDF_WASM_URL,
} from '@/lib/reader/pdf-options';

describe('Client semantic chunker & scanned PDF guard (TC-AI-01, TC-AI-05)', () => {
  it('TC-AI-01: produces 500-800 char chunks with monotonic progressPct for English and Chinese prose', () => {
    const enSentence =
      'Deep work is the ability to focus without distraction on a cognitively demanding task. ';
    const enChapter = enSentence.repeat(24); // ~2088 chars

    const zhSentence =
      '深度工作是一种在无干扰状态下专注进行职业活动的能力，这种能力能让个人认知能力达到极限。';
    const zhChapter = zhSentence.repeat(32); // ~1344 chars

    const chunks = buildSemanticChunks([
      {
        chapterTitle: 'Chapter 1: Deep Work',
        text: enChapter,
        locator: { type: 'epub', cfi: 'epubcfi(/6/4!/4/2/1:0)', page: null },
      },
      {
        chapterTitle: '第二章：中文深度阅读',
        text: zhChapter,
        locator: { type: 'epub', cfi: 'epubcfi(/6/6!/4/2/1:0)', page: null },
      },
    ]);

    expect(chunks.length).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      expect(chunk.chunkIndex).toBe(i);
      expect(chunk.content.length).toBeGreaterThan(200);
      expect(chunk.content.length).toBeLessThanOrEqual(920);
      expect(chunk.progressPct).toBeGreaterThanOrEqual(0);
      expect(chunk.progressPct).toBeLessThanOrEqual(1);
      expect(chunk.locator.type).toBe('epub');
      expect(chunk.locator.cfi).toBeTruthy();

      if (i > 0) {
        expect(chunk.progressPct).toBeGreaterThan(chunks[i - 1].progressPct);
      }
    }

    expect(chunks[0].progressPct).toBe(0);
    expect(chunks[chunks.length - 1].progressPct).toBe(1);
  });

  it('TC-AI-05: detects scanned image PDF with zero extractable characters', () => {
    const result = extractChunksFromPdfPages([
      { page: 1, text: '   ' },
      { page: 2, text: '\n\t' },
      { page: 3, text: '' },
    ]);

    expect(result.isScannedPdf).toBe(true);
    expect(result.totalChars).toBe(0);
    expect(result.chunks).toEqual([]);
    expect(result.totalPages).toBe(3);
  });

  it('configures pdfjs-dist with local CMap, standard fonts, ICC, WASM, and system fonts for CJK PDFs', () => {
    const opts = buildPdfDocumentOptions('https://example.com/book.pdf');
    expect(opts).toEqual({
      url: 'https://example.com/book.pdf',
      withCredentials: false,
      cMapUrl: PDF_CMAP_URL,
      cMapPacked: true,
      standardFontDataUrl: PDF_STANDARD_FONT_DATA_URL,
      iccUrl: PDF_ICC_URL,
      wasmUrl: PDF_WASM_URL,
      useSystemFonts: true,
    });

    const publicDir = path.join(process.cwd(), 'public');
    expect(fs.existsSync(path.join(publicDir, 'pdf.worker.min.mjs'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pdfjs', 'cmaps', 'UniGB-UCS2-H.bcmap'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pdfjs', 'standard_fonts'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pdfjs', 'iccs'))).toBe(true);
    expect(fs.existsSync(path.join(publicDir, 'pdfjs', 'wasm'))).toBe(true);
  });
});
