import type { PDFDocumentProxy } from 'pdfjs-dist';

export type ReaderSearchHit = {
  page: number;
  snippet: string;
};

export type SearchPdfTextOptions = {
  limit?: number;
  isCancelled?: () => boolean;
  onProgress?: (loaded: number, total: number) => void;
};

function pageText(items: Array<{ str?: string }>): string {
  return items
    .map(item => item.str ?? '')
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function snippetAround(text: string, index: number, radius = 36): string {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

export async function searchPdfText(
  doc: PDFDocumentProxy,
  query: string,
  options: SearchPdfTextOptions = {},
): Promise<ReaderSearchHit[]> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const limit = options.limit ?? 50;
  const hits: ReaderSearchHit[] = [];
  const total = doc.numPages;

  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    if (options.isCancelled?.()) break;
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = pageText(content.items as Array<{ str?: string }>);
    const index = text.toLowerCase().indexOf(needle);
    if (index >= 0) {
      hits.push({
        page: pageNumber,
        snippet: snippetAround(text, index),
      });
      if (hits.length >= limit) {
        options.onProgress?.(pageNumber, total);
        break;
      }
    }
    options.onProgress?.(pageNumber, total);
  }

  return hits;
}
