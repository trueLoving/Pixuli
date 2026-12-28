/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocalAssetIndexEntry } from '@pixuli/core/vault';
import { Schema } from '@milkdown/kit/prose/model';
import { EditorState } from '@milkdown/kit/prose/state';
import {
  expandNoteParents,
  readStoredExpandedFolders,
  readStoredSidebarWidth,
  UI_PREF_EXPANDED_FOLDERS,
  UI_PREFS_STORAGE_KEY,
  writeStoredExpandedFolders,
  writeStoredSidebarWidth,
} from '../src/helpers';
import {
  collectNoteSearchHits,
  findSearchMatches,
  splitSearchMatches,
} from '../src/notesSearch';
import {
  createNoteSearchCache,
  invalidateNoteSearchCache,
  loadNoteSearchContents,
  reconcileNoteSearchCache,
  setNoteSearchCache,
} from '../src/notesSearchCache';
import {
  createNoteSearchHighlightPlugin,
  findNoteSearchRanges,
  findSearchHighlightElement,
  noteSearchHighlightKey,
} from '../src/notesSearchHighlight';

function entry(
  relativePath: string,
  updatedAt = '2026-01-01T00:00:00.000Z',
): LocalAssetIndexEntry {
  return {
    id: relativePath,
    relativePath,
    name: relativePath,
    size: 10,
    width: 0,
    height: 0,
    mimeType: 'text/markdown',
    tags: [],
    createdAt: updatedAt,
    updatedAt,
  };
}

const encode = (text: string) => new TextEncoder().encode(text);

describe('notes folder expansion', () => {
  beforeEach(() => localStorage.clear());

  it('remembers expanded folders per workspace and notes root', () => {
    writeStoredSidebarWidth('/a', 360);
    writeStoredExpandedFolders('/a', 'notes', new Set(['notes', 'notes/work']));
    writeStoredExpandedFolders('/a', '', new Set(['other']));

    expect([...readStoredExpandedFolders('/a', 'notes')].sort()).toEqual([
      'notes',
      'notes/work',
    ]);
    expect([...readStoredExpandedFolders('/a', '')].sort()).toEqual([
      '',
      'other',
    ]);
    expect([...readStoredExpandedFolders('/b', 'notes')]).toEqual(['notes']);
    expect(readStoredSidebarWidth('/a')).toBe(360);

    writeStoredExpandedFolders('/a', 'notes', new Set(['notes']));
    expect([...readStoredExpandedFolders('/a', 'notes')]).toEqual(['notes']);
  });

  it('ignores malformed stored folders and writes without a workspace', () => {
    localStorage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({
        '/a': {
          [UI_PREF_EXPANDED_FOLDERS]: {
            notes: ['notes/a', 3, 'elsewhere'],
          },
        },
      }),
    );
    expect([...readStoredExpandedFolders('/a', 'notes')]).toEqual([
      'notes',
      'notes/a',
    ]);
    const before = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    writeStoredExpandedFolders(null, '', new Set(['x']));
    expect(localStorage.getItem(UI_PREFS_STORAGE_KEY)).toBe(before);
  });

  it('expands every parent of an opened note and keeps other folders', () => {
    const previous = new Set(['notes', 'notes/other']);
    expect([...expandNoteParents(previous, 'notes', 'notes/a/b/c.md')]).toEqual(
      ['notes', 'notes/other', 'notes/a', 'notes/a/b'],
    );
    expect([...expandNoteParents(new Set(), '', 'x/y.md')]).toEqual(['', 'x']);
    const same = new Set(['notes']);
    expect(expandNoteParents(same, 'notes', 'notes/a.md')).toBe(same);
  });
});

describe('notes search ranking and cache', () => {
  it('ranks file name matches before path and content matches', () => {
    const hits = collectNoteSearchHits({
      query: 'plan',
      paths: ['a.md', 'plan/b.md', 'c.md', 'd.md', 'e.md'],
      namesByPath: {
        'a.md': 'A.md',
        'plan/b.md': 'B.md',
        'c.md': 'My plan.md',
        'd.md': 'Plan next.md',
        'e.md': 'Plan.md',
      },
      contentsByPath: { 'a.md': 'the plan' },
    });
    expect(hits.map(hit => hit.path)).toEqual([
      'e.md',
      'd.md',
      'c.md',
      'plan/b.md',
      'a.md',
    ]);
  });

  it('splits literal case-insensitive matches for highlighting', () => {
    expect(splitSearchMatches('A.b and a.B', 'a.b')).toEqual([
      { text: 'A.b', match: true },
      { text: ' and ', match: false },
      { text: 'a.B', match: true },
    ]);
    expect(findSearchMatches('axb', 'a.b')).toEqual([]);
    expect(splitSearchMatches('text', '')).toEqual([
      { text: 'text', match: false },
    ]);
  });

  it('reports progress and rereads only files changed by sync', async () => {
    const cache = createNoteSearchCache();
    const files: Record<string, string> = {
      'a.md': 'first',
      'b.md': 'second',
    };
    const readFile = vi.fn(async (path: string) => encode(files[path]));
    const progress: number[] = [];
    reconcileNoteSearchCache(cache, [entry('a.md'), entry('b.md')]);

    const first = await loadNoteSearchContents({
      cache,
      paths: ['a.md', 'b.md'],
      readFile,
      isCancelled: () => false,
      onProgress: state => progress.push(state.loaded),
    });
    expect(first.contents).toEqual(files);
    expect(progress[0]).toBe(0);
    expect(readFile).toHaveBeenCalledTimes(2);

    readFile.mockClear();
    files['b.md'] = 'synced';
    reconcileNoteSearchCache(cache, [
      entry('a.md'),
      entry('b.md', '2026-01-02T00:00:00.000Z'),
    ]);
    const second = await loadNoteSearchContents({
      cache,
      paths: ['a.md', 'b.md'],
      readFile,
      isCancelled: () => false,
    });
    expect(readFile.mock.calls.map(call => call[0])).toEqual(['b.md']);
    expect(second.contents['b.md']).toBe('synced');

    reconcileNoteSearchCache(cache, [
      entry('b.md', '2026-01-02T00:00:00.000Z'),
    ]);
    expect(cache.contents['a.md']).toBeUndefined();
  });

  it('does not overwrite newer saved content with an in-flight read', async () => {
    const cache = createNoteSearchCache();
    reconcileNoteSearchCache(cache, [entry('a.md')]);
    const result = await loadNoteSearchContents({
      cache,
      paths: ['a.md'],
      isCancelled: () => false,
      readFile: async () => {
        setNoteSearchCache(cache, 'a.md', 'saved');
        return encode('old');
      },
    });
    expect(result.contents['a.md']).toBe('saved');
  });

  it('retries a read when the file is invalidated during loading', async () => {
    const cache = createNoteSearchCache();
    reconcileNoteSearchCache(cache, [entry('a.md')]);
    let calls = 0;
    const result = await loadNoteSearchContents({
      cache,
      paths: ['a.md'],
      isCancelled: () => false,
      readFile: async () => {
        calls += 1;
        if (calls === 1) {
          invalidateNoteSearchCache(cache, 'a.md');
          return encode('old');
        }
        return encode('new');
      },
    });
    expect(result.contents['a.md']).toBe('new');
  });

  it('counts failed reads and stops cancelled searches', async () => {
    const cache = createNoteSearchCache();
    const failed = await loadNoteSearchContents({
      cache,
      paths: ['a.md'],
      isCancelled: () => false,
      readFile: async () => {
        throw new Error('missing');
      },
    });
    expect(failed.failed).toBe(1);

    let cancelled = false;
    await loadNoteSearchContents({
      cache,
      paths: ['a.md'],
      isCancelled: () => cancelled,
      readFile: async () => {
        cancelled = true;
        return encode('late');
      },
    });
    expect(cache.contents['a.md']).toBeUndefined();
  });
});

describe('notes editor search highlighting', () => {
  const schema = new Schema({
    nodes: {
      doc: { content: 'paragraph+' },
      paragraph: { content: 'inline*', toDOM: () => ['p', 0] },
      text: { group: 'inline' },
      hard_break: { group: 'inline', inline: true, toDOM: () => ['br'] },
    },
    marks: {
      strong: { toDOM: () => ['strong', 0] },
    },
  });

  const doc = schema.node('doc', null, [
    schema.node('paragraph', null, [
      schema.text('Hello '),
      schema.text('Wo', [schema.marks.strong.create()]),
      schema.text('rld'),
      schema.node('hard_break'),
      schema.text('next'),
    ]),
    schema.node('paragraph', null, [schema.text('WORLD')]),
  ]);

  it('finds matches across inline formatting without crossing paragraphs', () => {
    const ranges = findNoteSearchRanges(doc, 'world');
    expect(ranges.map(range => doc.textBetween(range.from, range.to))).toEqual([
      'World',
      'WORLD',
    ]);
    expect(findNoteSearchRanges(doc, 'next world')).toEqual([]);
    expect(findNoteSearchRanges(doc, 'worldnext')).toEqual([]);
  });

  it('updates decorations when the document or query changes', () => {
    let state = EditorState.create({
      doc,
      plugins: [createNoteSearchHighlightPlugin('world')],
    });
    expect(
      noteSearchHighlightKey.getState(state)?.decorations.find(),
    ).toHaveLength(2);

    state = state.apply(state.tr.insertText(' world', 1));
    expect(
      noteSearchHighlightKey.getState(state)?.decorations.find(),
    ).toHaveLength(3);

    state = state.apply(state.tr.setMeta(noteSearchHighlightKey, ''));
    expect(
      noteSearchHighlightKey.getState(state)?.decorations.find(),
    ).toHaveLength(0);
  });

  it('locates highlighted text and falls back to custom rendered content', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<div class="ProseMirror"><pre>custom keyword</pre><p><span class="ext-notes-search-match--first">keyword</span></p></div>';
    expect(findSearchHighlightElement(root, 'keyword')?.tagName).toBe('SPAN');
    root.querySelector('span')?.remove();
    expect(findSearchHighlightElement(root, 'keyword')?.tagName).toBe('PRE');
    expect(findSearchHighlightElement(root, '')).toBeNull();
  });
});
