import type { PDFDocumentProxy } from 'pdfjs-dist';

export type ReaderOutlineItem = {
  title: string;
  page: number | null;
  depth: number;
};

type OutlineNode = {
  title?: string;
  dest?: unknown;
  items?: OutlineNode[];
};

async function resolveOutlinePage(
  doc: PDFDocumentProxy,
  dest: unknown,
): Promise<number | null> {
  try {
    let explicit = dest;
    if (typeof dest === 'string') {
      explicit = await doc.getDestination(dest);
    }
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const ref = explicit[0];
    if (typeof ref === 'number') return ref + 1;
    if (ref && typeof ref === 'object') {
      const index = await doc.getPageIndex(
        ref as Parameters<PDFDocumentProxy['getPageIndex']>[0],
      );
      return index + 1;
    }
    return null;
  } catch {
    return null;
  }
}

export async function flattenPdfOutline(
  doc: PDFDocumentProxy,
): Promise<ReaderOutlineItem[]> {
  const outline = (await doc.getOutline()) as OutlineNode[] | null;
  if (!outline?.length) return [];

  const items: ReaderOutlineItem[] = [];

  const walk = async (nodes: OutlineNode[], depth: number) => {
    for (const node of nodes) {
      items.push({
        title: (node.title || '').trim() || '—',
        page: await resolveOutlinePage(doc, node.dest),
        depth,
      });
      if (node.items?.length) {
        await walk(node.items, depth + 1);
      }
    }
  };

  await walk(outline, 0);
  return items;
}
