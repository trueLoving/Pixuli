import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { findSearchMatches, normalizeSearchQuery } from './notesSearch';

const MAX_HIGHLIGHTS = 1000;

export function findNoteSearchRanges(
  doc: ProseNode,
  query: string,
): { from: number; to: number }[] {
  const q = normalizeSearchQuery(query);
  const ranges: { from: number; to: number }[] = [];
  if (!q) return ranges;
  doc.descendants((node, pos) => {
    if (ranges.length >= MAX_HIGHLIGHTS) return false;
    if (!node.isTextblock) return true;
    let text = '';
    const positions: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText && child.text) {
        for (let i = 0; i < child.text.length; i += 1) {
          text += child.text[i];
          positions.push(pos + 1 + offset + i);
        }
      } else {
        text += '\n';
        positions.push(-1);
      }
    });
    for (const match of findSearchMatches(text, q)) {
      const from = positions[match.start];
      const last = positions[match.end - 1];
      if (from >= 0 && last >= 0) {
        ranges.push({ from, to: last + 1 });
      }
      if (ranges.length >= MAX_HIGHLIGHTS) break;
    }
    return false;
  });
  return ranges;
}

export const noteSearchHighlightKey = new PluginKey<{
  query: string;
  decorations: DecorationSet;
}>('ext-notes-search-highlight');

function buildDecorations(doc: ProseNode, query: string): DecorationSet {
  return DecorationSet.create(
    doc,
    findNoteSearchRanges(doc, query).map((range, index) =>
      Decoration.inline(range.from, range.to, {
        class:
          index === 0
            ? 'ext-notes-search-match ext-notes-search-match--first'
            : 'ext-notes-search-match',
      }),
    ),
  );
}

export function createNoteSearchHighlightPlugin(initialQuery: string): Plugin {
  return new Plugin({
    key: noteSearchHighlightKey,
    state: {
      init: (_config, state) => ({
        query: initialQuery,
        decorations: buildDecorations(state.doc, initialQuery),
      }),
      apply: (tr, previous) => {
        const meta = tr.getMeta(noteSearchHighlightKey) as string | undefined;
        const query = meta ?? previous.query;
        if (meta === undefined && !tr.docChanged) return previous;
        if (!query && !previous.query) return previous;
        return { query, decorations: buildDecorations(tr.doc, query) };
      },
    },
    props: {
      decorations(state) {
        return noteSearchHighlightKey.getState(state)?.decorations;
      },
    },
  });
}

/** 代码块等内容由自定义节点渲染时，定位到包含关键词的文本 */
export function findSearchHighlightElement(
  root: HTMLElement,
  query: string,
): HTMLElement | null {
  const q = normalizeSearchQuery(query);
  if (!q) return null;
  const highlighted = root.querySelector<HTMLElement>(
    '.ext-notes-search-match--first',
  );
  if (highlighted) return highlighted;
  const editor = root.querySelector<HTMLElement>('.ProseMirror') ?? root;
  const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    if (findSearchMatches(current.textContent ?? '', q).length > 0) {
      return current.parentElement;
    }
    current = walker.nextNode();
  }
  return null;
}
