import {
  buildSemanticChunks,
  type ChunkPayload,
  type ExtractedSection,
} from '@/lib/reader/chunker';

export interface EpubExtractionResult {
  chunks: ChunkPayload[];
  totalChars: number;
  sectionCount: number;
}

function extractTextFromHtmlDocument(docOrHtml: Document | string): string {
  if (typeof docOrHtml === 'string') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(docOrHtml, 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
    return (doc.body?.textContent ?? doc.documentElement?.textContent ?? '').trim();
  }

  const cloned = docOrHtml.cloneNode(true) as Document;
  cloned.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
  return (cloned.body?.textContent ?? cloned.documentElement?.textContent ?? '').trim();
}

/**
 * Extracts chapters and semantic chunks from an EPUB file in the browser using foliate-js.
 */
export async function extractEpubChunksFromUrl(
  downloadUrl: string,
  onProgress?: (current: number, total: number) => void
): Promise<EpubExtractionResult> {
  const { makeBook } = await import('foliate-js/view.js');

  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch EPUB for indexing (HTTP ${res.status}).`);
  }

  const blob = await res.blob();
  const file = new File([blob], 'book.epub', { type: 'application/epub+zip' });
  const book = await makeBook(file);

  // Build href -> TOC label map for chapter titles
  const tocTitleMap = new Map<string, string>();
  const walkToc = (
    items: Array<{ label?: string; href?: string; subitems?: unknown[] }> | undefined
  ) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (item.href && item.label) {
        const cleanHref = item.href.split('#')[0];
        if (!tocTitleMap.has(cleanHref)) {
          tocTitleMap.set(cleanHref, item.label.trim());
        }
      }
      if (Array.isArray(item.subitems)) {
        walkToc(
          item.subitems as Array<{
            label?: string;
            href?: string;
            subitems?: unknown[];
          }>
        );
      }
    }
  };
  walkToc(book.toc);

  const sections: ExtractedSection[] = [];
  let totalChars = 0;
  const totalSections = book.sections?.length ?? 0;

  for (let i = 0; i < totalSections; i++) {
    const section = book.sections[i];
    onProgress?.(i + 1, totalSections);

    if (!section?.load) continue;

    try {
      const loaded = await section.load();
      let text = '';
      let headingFallback = '';

      if (typeof loaded === 'string') {
        if (loaded.startsWith('blob:') || loaded.startsWith('http')) {
          const htmlRes = await fetch(loaded);
          const html = await htmlRes.text();
          text = extractTextFromHtmlDocument(html);
        } else {
          text = extractTextFromHtmlDocument(loaded);
        }
      } else if (loaded && typeof loaded === 'object') {
        headingFallback =
          loaded.querySelector?.('h1, h2, h3, title')?.textContent?.trim() ?? '';
        text = extractTextFromHtmlDocument(loaded);
      }

      if (!text.trim()) continue;
      totalChars += text.trim().length;

      const chapterTitle =
        tocTitleMap.get(section.id) ||
        headingFallback ||
        `Section ${i + 1}`;

      const cfi = section.cfi || `epubcfi(/6/${(i + 1) * 2}!/4/2/1:0)`;

      sections.push({
        chapterTitle,
        text,
        locator: {
          type: 'epub',
          cfi,
          page: null,
          chapterTitle,
        },
      });
    } catch {
      // Skip non-text or malformed spine items without aborting full book indexing
    }
  }

  const chunks = buildSemanticChunks(sections);
  return {
    chunks,
    totalChars,
    sectionCount: totalSections,
  };
}
