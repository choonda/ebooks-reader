import type { CitationItem } from '@/types/domain';

export type ParsedMessageSegment =
  | { type: 'text'; text: string }
  | { type: 'citation'; citation: CitationItem; displayIndex: number };

const CITE_TOKEN_REGEX = /\[cite:([A-Za-z0-9_-]+)\]/g;

/**
 * Parses assistant text containing `[cite:<id>]` tokens against the grounded
 * citation manifest. Unknown or hallucinated citation IDs are safely ignored.
 */
export function parseCitationSegments(
  content: string,
  citations: CitationItem[]
): ParsedMessageSegment[] {
  const byId = new Map<string, CitationItem>();
  for (const item of citations) {
    byId.set(item.id, item);
  }

  const segments: ParsedMessageSegment[] = [];
  const assignedIndex = new Map<string, number>();
  let nextIndex = 1;
  let lastCursor = 0;

  CITE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = CITE_TOKEN_REGEX.exec(content)) !== null) {
    const [fullMatch, id] = match;
    const matchStart = match.index;

    if (matchStart > lastCursor) {
      segments.push({
        type: 'text',
        text: content.slice(lastCursor, matchStart),
      });
    }

    const citation = byId.get(id);
    if (citation) {
      let displayIndex = assignedIndex.get(id);
      if (displayIndex === undefined) {
        displayIndex = nextIndex++;
        assignedIndex.set(id, displayIndex);
      }
      segments.push({
        type: 'citation',
        citation,
        displayIndex,
      });
    }
    // Hallucinated/unknown [cite:...] tokens are silently dropped

    lastCursor = matchStart + fullMatch.length;
  }

  if (lastCursor < content.length) {
    segments.push({
      type: 'text',
      text: content.slice(lastCursor),
    });
  }

  return segments;
}

/**
 * Formats a concise chip label like `[Deep Work · Ch.3]` or `[Deep Work · p.42]`.
 */
export function formatCitationChipLabel(citation: CitationItem): string {
  const bookShort =
    citation.bookTitle.length > 22
      ? `${citation.bookTitle.slice(0, 20)}…`
      : citation.bookTitle;

  const locLabel =
    citation.chapterTitle?.trim() ||
    (citation.locator.type === 'pdf' && citation.locator.page
      ? `p.${citation.locator.page}`
      : 'Passage');

  const shortLoc =
    locLabel.length > 18 ? `${locLabel.slice(0, 16)}…` : locLabel;

  return `${bookShort} · ${shortLoc}`;
}

/**
 * Serializes retrieved citations into a structured context block for grounded RAG prompts.
 */
export function buildSourcesContextBlock(citations: CitationItem[]): string {
  if (citations.length === 0) {
    return '(No indexed passages retrieved.)';
  }

  return citations
    .map((c, idx) => {
      const tag = c.sourceType === 'highlight' ? 'User Highlight' : 'Book Passage';
      const chapter = c.chapterTitle ? ` | Section: ${c.chapterTitle}` : '';
      return `[Source ${idx + 1} | ID: ${c.id} | Type: ${tag} | Book: ${c.bookTitle}${chapter}]\n${c.snippet}`;
    })
    .join('\n\n---\n\n');
}
