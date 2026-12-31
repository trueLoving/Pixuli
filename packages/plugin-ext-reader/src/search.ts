import type { PDFDocumentProxy } from 'pdfjs-dist';

export type ReaderSearchHit = {
  page: number;
  snippet: string;
  /** 本页第几处命中，从 0 计 */
  occurrence: number;
};

export type SearchPdfTextOptions = {
  limit?: number;
  isCancelled?: () => boolean;
  onProgress?: (loaded: number, total: number) => void;
};

function pageText(items: Array<{ str?: string }>): string {
  return items.map(item => item.str ?? '').join('');
}

function snippetAround(text: string, index: number, radius = 36): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

export function findSearchOccurrences(text: string, query: string): number[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const haystack = text.toLowerCase();
  const indexes: number[] = [];
  let from = 0;
  while (from <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, from);
    if (index < 0) break;
    indexes.push(index);
    from = index + Math.max(needle.length, 1);
  }
  return indexes;
}

export async function searchPdfText(
  doc: PDFDocumentProxy,
  query: string,
  options: SearchPdfTextOptions = {},
): Promise<ReaderSearchHit[]> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const limit = options.limit ?? 200;
  const hits: ReaderSearchHit[] = [];
  const total = doc.numPages;

  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    if (options.isCancelled?.()) break;
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = pageText(content.items as Array<{ str?: string }>);
    const indexes = findSearchOccurrences(text, needle);
    for (let occurrence = 0; occurrence < indexes.length; occurrence += 1) {
      hits.push({
        page: pageNumber,
        snippet: snippetAround(text, indexes[occurrence] ?? 0),
        occurrence,
      });
      if (hits.length >= limit) {
        options.onProgress?.(pageNumber, total);
        return hits;
      }
    }
    options.onProgress?.(pageNumber, total);
  }

  return hits;
}
