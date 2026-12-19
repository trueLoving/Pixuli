import { describe, expect, it } from 'vitest';
import {
  collectNoteSearchHits,
  contentSnippet,
  noteNameMatches,
} from '../src/notesSearch';

describe('notes search', () => {
  it('matches file name, display name and path', () => {
    expect(noteNameMatches('日记', '日记.md', 'notes/日记.md')).toBe(true);
    expect(noteNameMatches('notes/a', 'A.md', 'notes/a.md')).toBe(true);
    expect(noteNameMatches('zzz', '日记.md', 'notes/日记.md')).toBe(false);
  });

  it('builds a content snippet around the query', () => {
    expect(
      contentSnippet('今天写了一篇旅行日记，天气很好。', '旅行'),
    ).toContain('旅行');
    expect(contentSnippet('无关内容', '旅行')).toBe('');
  });

  it('returns name hits before requiring file content', () => {
    const hits = collectNoteSearchHits({
      query: '日记',
      paths: ['notes/日记.md', 'notes/todo.md'],
      namesByPath: { 'notes/日记.md': '日记.md', 'notes/todo.md': 'todo.md' },
      contentsByPath: { 'notes/todo.md': '记得写日记' },
    });
    expect(hits.map(hit => hit.path).sort()).toEqual([
      'notes/todo.md',
      'notes/日记.md',
    ]);
    expect(hits.find(hit => hit.path === 'notes/todo.md')?.matchedContent).toBe(
      true,
    );
  });
});
