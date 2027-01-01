export const PDF_WORKER_SRC = '/pdf.worker.min.mjs';
export const PDF_CMAP_URL = '/pdfjs/cmaps/';
export const PDF_STANDARD_FONT_DATA_URL = '/pdfjs/standard_fonts/';
export const PDF_ICC_URL = '/pdfjs/iccs/';
export const PDF_WASM_URL = '/pdfjs/wasm/';

export interface PdfDocumentInitOptions {
  url: string;
  withCredentials: false;
  cMapUrl: string;
  cMapPacked: true;
  standardFontDataUrl: string;
  iccUrl: string;
  wasmUrl: string;
  useSystemFonts: true;
}

/**
 * Shared pdfjs-dist document initialization parameters with local CMap,
 * Standard Font, ICC profile, and WASM assets plus system font fallback so
 * non-embedded CJK (Chinese/Japanese/Korean) PDFs render and extract cleanly.
 */
export function buildPdfDocumentOptions(url: string): PdfDocumentInitOptions {
  return {
    url,
    withCredentials: false,
    cMapUrl: PDF_CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: PDF_STANDARD_FONT_DATA_URL,
    iccUrl: PDF_ICC_URL,
    wasmUrl: PDF_WASM_URL,
    useSystemFonts: true,
  };
}
