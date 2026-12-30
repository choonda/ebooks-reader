import JSZip from 'jszip';
import type { BookFormat } from '@/types/domain';

export interface ExtractedBookMetadata {
  title: string;
  author: string;
  description: string | null;
  coverBlob: Blob | null;
  coverContentType: 'image/jpeg' | 'image/png' | 'image/webp' | null;
}

function cleanFilenameTitle(filename: string): string {
  return filename
    .replace(/\.(epub|pdf)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferImageMime(path: string, declaredType?: string | null): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const mime = (declaredType ?? '').toLowerCase();
  if (mime === 'image/png' || path.toLowerCase().endsWith('.png')) return 'image/png';
  if (mime === 'image/webp' || path.toLowerCase().endsWith('.webp')) return 'image/webp';
  if (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    path.toLowerCase().endsWith('.jpg') ||
    path.toLowerCase().endsWith('.jpeg')
  ) {
    return 'image/jpeg';
  }
  return null;
}

function resolveRelativeZipPath(baseFilePath: string, relativePath: string): string {
  const baseParts = baseFilePath.split('/');
  baseParts.pop();
  const relParts = decodeURIComponent(relativePath).split('/');

  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return baseParts.join('/');
}

async function extractEpubMetadata(file: File): Promise<ExtractedBookMetadata> {
  const fallbackTitle = cleanFilenameTitle(file.name) || 'Untitled Book';

  try {
    const zip = await JSZip.loadAsync(file);
    const containerXml = await zip.file('META-INF/container.xml')?.async('string');
    if (!containerXml) {
      return {
        title: fallbackTitle,
        author: 'Unknown',
        description: null,
        coverBlob: null,
        coverContentType: null,
      };
    }

    const parser = new DOMParser();
    const containerDoc = parser.parseFromString(containerXml, 'application/xml');
    const rootfilePath = containerDoc
      .querySelector('rootfile')
      ?.getAttribute('full-path');

    if (!rootfilePath) {
      return {
        title: fallbackTitle,
        author: 'Unknown',
        description: null,
        coverBlob: null,
        coverContentType: null,
      };
    }

    const opfXml = await zip.file(rootfilePath)?.async('string');
    if (!opfXml) {
      return {
        title: fallbackTitle,
        author: 'Unknown',
        description: null,
        coverBlob: null,
        coverContentType: null,
      };
    }

    const opfDoc = parser.parseFromString(opfXml, 'application/xml');
    const getDcText = (localName: string): string | null => {
      const byNs = opfDoc.getElementsByTagNameNS('*', localName);
      if (byNs.length > 0) {
        const text = byNs[0].textContent?.trim();
        if (text) return text;
      }
      return null;
    };

    const title = getDcText('title') || fallbackTitle;
    const author = getDcText('creator') || 'Unknown';
    const description = getDcText('description');

    // Locate cover image in OPF manifest (EPUB3 properties="cover-image" or EPUB2 <meta name="cover">)
    const manifestItems = Array.from(opfDoc.getElementsByTagNameNS('*', 'item'));
    let coverItem = manifestItems.find((el) =>
      (el.getAttribute('properties') ?? '').split(/\s+/).includes('cover-image')
    );

    if (!coverItem) {
      const metaNodes = Array.from(opfDoc.getElementsByTagNameNS('*', 'meta'));
      const coverMeta = metaNodes.find(
        (m) => (m.getAttribute('name') ?? '').toLowerCase() === 'cover'
      );
      const coverId = coverMeta?.getAttribute('content');
      if (coverId) {
        coverItem = manifestItems.find((el) => el.getAttribute('id') === coverId);
      }
    }

    if (!coverItem) {
      coverItem = manifestItems.find((el) => {
        const id = (el.getAttribute('id') ?? '').toLowerCase();
        const mediaType = (el.getAttribute('media-type') ?? '').toLowerCase();
        return id.includes('cover') && mediaType.startsWith('image/');
      });
    }

    let coverBlob: Blob | null = null;
    let coverContentType: 'image/jpeg' | 'image/png' | 'image/webp' | null = null;

    if (coverItem) {
      const href = coverItem.getAttribute('href');
      const mediaType = coverItem.getAttribute('media-type');
      if (href) {
        const resolvedPath = resolveRelativeZipPath(rootfilePath, href);
        const zipEntry = zip.file(resolvedPath);
        const inferredMime = inferImageMime(resolvedPath, mediaType);
        if (zipEntry && inferredMime) {
          const rawBytes = await zipEntry.async('arraybuffer');
          if (rawBytes.byteLength > 0 && rawBytes.byteLength <= 5 * 1024 * 1024) {
            coverBlob = new Blob([rawBytes], { type: inferredMime });
            coverContentType = inferredMime;
          }
        }
      }
    }

    return {
      title,
      author,
      description,
      coverBlob,
      coverContentType,
    };
  } catch {
    return {
      title: fallbackTitle,
      author: 'Unknown',
      description: null,
      coverBlob: null,
      coverContentType: null,
    };
  }
}

export async function extractClientBookMetadata(
  file: File,
  format: BookFormat
): Promise<ExtractedBookMetadata> {
  if (format === 'epub') {
    return extractEpubMetadata(file);
  }

  return {
    title: cleanFilenameTitle(file.name) || 'Untitled PDF',
    author: 'Unknown',
    description: null,
    coverBlob: null,
    coverContentType: null,
  };
}
