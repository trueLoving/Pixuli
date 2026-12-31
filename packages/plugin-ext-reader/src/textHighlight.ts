export const READER_HIT_CLASS = 'reader-text-hit';
export const READER_HIT_CURRENT_CLASS = 'reader-text-hit--current';

type TextPiece = {
  node: Text;
  start: number;
  end: number;
};

function collectTextPieces(root: HTMLElement): {
  text: string;
  pieces: TextPiece[];
} {
  const pieces: TextPiece[] = [];
  let text = '';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const node = current as Text;
    const value = node.nodeValue ?? '';
    if (value) {
      const start = text.length;
      text += value;
      pieces.push({ node, start, end: text.length });
    }
    current = walker.nextNode();
  }
  return { text, pieces };
}

export function clearTextHighlights(root: HTMLElement): void {
  const marks = [...root.querySelectorAll(`mark.${READER_HIT_CLASS}`)];
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) continue;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parent.normalize();
  }
}

function wrapRange(
  pieces: TextPiece[],
  start: number,
  end: number,
  current: boolean,
): void {
  for (let i = pieces.length - 1; i >= 0; i -= 1) {
    const piece = pieces[i];
    if (!piece || piece.end <= start || piece.start >= end) continue;
    const node = piece.node;
    const value = node.nodeValue ?? '';
    const localStart = Math.max(0, start - piece.start);
    const localEnd = Math.min(value.length, end - piece.start);
    if (localStart >= localEnd) continue;

    let target = node;
    if (localEnd < value.length) target.splitText(localEnd);
    if (localStart > 0) target = target.splitText(localStart);

    const mark = document.createElement('mark');
    mark.className = current
      ? `${READER_HIT_CLASS} ${READER_HIT_CURRENT_CLASS}`
      : READER_HIT_CLASS;
    target.parentNode?.replaceChild(mark, target);
    mark.appendChild(target);
  }
}

/** 在文字层里标出查询命中；返回本页命中数 */
export function highlightTextLayer(
  root: HTMLElement,
  query: string,
  currentOccurrence: number | null,
): number {
  clearTextHighlights(root);
  const needle = query.trim();
  if (!needle) return 0;

  const initial = collectTextPieces(root);
  if (!initial.text || initial.pieces.length === 0) return 0;

  const haystack = initial.text.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  const ranges: Array<{ start: number; end: number }> = [];
  let from = 0;
  while (from <= haystack.length - lowerNeedle.length) {
    const index = haystack.indexOf(lowerNeedle, from);
    if (index < 0) break;
    ranges.push({ start: index, end: index + lowerNeedle.length });
    from = index + Math.max(lowerNeedle.length, 1);
  }

  for (let i = ranges.length - 1; i >= 0; i -= 1) {
    const range = ranges[i];
    if (!range) continue;
    wrapRange(
      collectTextPieces(root).pieces,
      range.start,
      range.end,
      currentOccurrence === i,
    );
  }
  return ranges.length;
}
