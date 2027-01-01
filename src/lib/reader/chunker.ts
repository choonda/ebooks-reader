import type { Locator } from '@/types/domain';

export interface ExtractedSection {
  chapterTitle: string;
  text: string;
  locator: Locator;
}

export interface ChunkPayload {
  chunkIndex: number;
  chapterTitle: string;
  content: string;
  progressPct: number;
  locator: Locator;
}

export interface ChunkerOptions {
  minChars?: number;
  maxChars?: number;
}

const DEFAULT_MIN_CHARS = 500;
const DEFAULT_MAX_CHARS = 800;

function normalizeWhitespace(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Splits a long paragraph into sentence-aware pieces <= maxChars (works for both CJK and Latin).
 */
function splitLongParagraph(paragraph: string, maxChars: number): string[] {
  if (paragraph.length <= maxChars) {
    return [paragraph];
  }

  // Split after English or CJK sentence terminators while keeping punctuation
  const sentences = paragraph
    .split(/(?<=[。！？.!?…；;])\s*/u)
    .map((s) => s.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  let buffer = '';

  const flushBuffer = () => {
    if (buffer.trim()) {
      pieces.push(buffer.trim());
    }
    buffer = '';
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChars) {
      flushBuffer();
      // Hard-slice very long run-on sentences cleanly on word/char boundary
      let offset = 0;
      while (offset < sentence.length) {
        let end = Math.min(sentence.length, offset + maxChars);
        if (end < sentence.length) {
          const lastSpace = sentence.lastIndexOf(' ', end);
          if (lastSpace > offset + Math.floor(maxChars * 0.6)) {
            end = lastSpace;
          }
        }
        const slice = sentence.slice(offset, end).trim();
        if (slice) pieces.push(slice);
        offset = end;
      }
      continue;
    }

    const separator = buffer && !/[\u4e00-\u9fff]$/.test(buffer) ? ' ' : '';
    if (buffer && buffer.length + separator.length + sentence.length > maxChars) {
      flushBuffer();
      buffer = sentence;
    } else {
      buffer = buffer ? `${buffer}${separator}${sentence}` : sentence;
    }
  }

  flushBuffer();
  return pieces;
}

function splitSectionIntoChunks(
  text: string,
  minChars: number,
  maxChars: number
): string[] {
  const normalized = normalizeWhitespace(text);
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => splitLongParagraph(p, maxChars));

  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (!current) {
      current = para;
      continue;
    }

    const candidate = `${current}\n\n${para}`;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else if (current.length < minChars && para.length <= maxChars) {
      // Allow slight flexibility only if paragraph fits cleanly, otherwise start new chunk
      chunks.push(current);
      current = para;
    } else {
      chunks.push(current);
      current = para;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  // Merge tiny trailing fragment into previous chunk if combined length stays reasonable
  if (
    chunks.length >= 2 &&
    chunks[chunks.length - 1].length < Math.floor(minChars * 0.45) &&
    chunks[chunks.length - 2].length + chunks[chunks.length - 1].length + 2 <= maxChars + 120
  ) {
    const tail = chunks.pop()!;
    chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${tail}`;
  }

  return chunks;
}

/**
 * Converts extracted EPUB/PDF sections into 500-800 char semantic chunks with
 * monotonically increasing progressPct (0..1) and jumpable Locators.
 */
export function buildSemanticChunks(
  sections: ExtractedSection[],
  options: ChunkerOptions = {}
): ChunkPayload[] {
  const minChars = options.minChars ?? DEFAULT_MIN_CHARS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;

  const rawChunks: Array<{
    chapterTitle: string;
    content: string;
    locator: Locator;
  }> = [];

  for (const section of sections) {
    const parts = splitSectionIntoChunks(section.text, minChars, maxChars);
    for (const part of parts) {
      rawChunks.push({
        chapterTitle: section.chapterTitle,
        content: part,
        locator: {
          ...section.locator,
          chapterTitle: section.chapterTitle || section.locator.chapterTitle || null,
          quote: part.slice(0, 160),
        },
      });
    }
  }

  const total = rawChunks.length;
  if (total === 0) {
    return [];
  }

  return rawChunks.map((item, idx) => ({
    chunkIndex: idx,
    chapterTitle: item.chapterTitle,
    content: item.content,
    progressPct:
      total === 1 ? 0 : Number((idx / (total - 1)).toFixed(4)),
    locator: item.locator,
  }));
}
