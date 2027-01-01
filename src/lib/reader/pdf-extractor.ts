import {
  buildSemanticChunks,
  type ChunkPayload,
  type ExtractedSection,
} from '@/lib/reader/chunker';
import { buildPdfDocumentOptions, PDF_WORKER_SRC } from '@/lib/reader/pdf-options';

export interface PdfExtractionResult {
  chunks: ChunkPayload[];
  totalChars: number;
  totalPages: number;
  isScannedPdf: boolean;
}

/**
 * Pure helper converting extracted PDF page texts into semantic chunks and
 * detecting scanned image PDFs (zero extractable characters).
 */
export function extractChunksFromPdfPages(
  pages: Array<{ page: number; text: string }>
): PdfExtractionResult {
  const sections: ExtractedSection[] = [];
  let totalChars = 0;

  for (const item of pages) {
    const trimmed = item.text.trim();
    if (!trimmed) continue;
    totalChars += trimmed.replace(/\s+/g, '').length;

    const chapterTitle = `Page ${item.page}`;
    sections.push({
      chapterTitle,
      text: trimmed,
      locator: {
        type: 'pdf',
        cfi: null,
        page: item.page,
        chapterTitle,
      },
    });
  }

  if (totalChars === 0) {
    return {
      chunks: [],
      totalChars: 0,
      totalPages: pages.length,
      isScannedPdf: true,
    };
  }

  return {
    chunks: buildSemanticChunks(sections),
    totalChars,
    totalPages: pages.length,
    isScannedPdf: false,
  };
}

/**
 * Extracts text layer per page from a PDF in the browser via pdfjs-dist.
 * Detects zero-text scanned PDFs without making any AI API calls.
 */
export async function extractPdfChunksFromUrl(
  downloadUrl: string,
  onProgress?: (currentPage: number, totalPages: number) => void
): Promise<PdfExtractionResult> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;

  const loadingTask = pdfjsLib.getDocument(buildPdfDocumentOptions(downloadUrl));
  const doc = await loadingTask.promise;

  try {
    const totalPages = doc.numPages;
    const pages: Array<{ page: number; text: string }> = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      onProgress?.(pageNum, totalPages);
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      pages.push({ page: pageNum, text });
    }

    return extractChunksFromPdfPages(pages);
  } finally {
    await loadingTask.destroy();
  }
}
