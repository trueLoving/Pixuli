import { describe, expect, it } from 'vitest';
import {
  noteImageFileName,
  relativeMarkdownAssetPath,
  resolveNoteAssetPath,
  uniqueAssetPath,
} from '../src/notesAssets';
import { remapBookmarkPaths } from '../src/helpers';

describe('notes assets', () => {
  it('sanitizes image file names and keeps a usable extension', () => {
    expect(noteImageFileName('旅行 图.PNG')).toBe('旅行 图.png');
    expect(noteImageFileName('paste', 'image/jpeg')).toBe('paste.jpg');
  });

  it('allocates a unique path beside the note', () => {
    expect(uniqueAssetPath('notes', 'pic.png', ['notes/pic.png'])).toBe(
      'notes/pic-2.png',
    );
  });

  it('writes markdown paths relative to the note', () => {
    expect(relativeMarkdownAssetPath('notes/a.md', 'notes/pic.png')).toBe(
      'pic.png',
    );
    expect(relativeMarkdownAssetPath('notes/sub/a.md', 'notes/pic.png')).toBe(
      '../pic.png',
    );
  });

  it('resolves relative image src against the note directory', () => {
    expect(resolveNoteAssetPath('notes/a.md', 'pic.png')).toBe('notes/pic.png');
    expect(resolveNoteAssetPath('notes/sub/a.md', '../pic.png')).toBe(
      'notes/pic.png',
    );
    expect(resolveNoteAssetPath('notes/a.md', 'https://x/y.png')).toBeNull();
  });

  it('remaps bookmark paths after move or rename', () => {
    expect(remapBookmarkPaths(['a.md', 'b.md'], 'a.md', 'notes/a.md')).toEqual([
      'b.md',
      'notes/a.md',
    ]);
  });
});
