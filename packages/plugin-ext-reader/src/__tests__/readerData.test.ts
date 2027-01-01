import { describe, expect, it } from 'vitest';
import {
  hasBookmark,
  parseReaderPluginData,
  toggleBookmark,
} from '../readerData';

describe('reader plugin data', () => {
  it('parses progress and bookmarks and drops invalid rows', () => {
    const parsed = parseReaderPluginData({
      lastOpenedPath: 'a.pdf',
      progress: {
        'a.pdf': { page: 3.8, updatedAt: 't' },
        bad: { page: 0 },
      },
      bookmarks: [
        { path: 'a.pdf', page: 2, title: 'A' },
        { path: 'a.pdf', page: 2, title: 'dup' },
        { path: '', page: 1 },
      ],
    });
    expect(parsed.lastOpenedPath).toBe('a.pdf');
    expect(parsed.progress).toEqual({
      'a.pdf': { page: 3, updatedAt: 't' },
    });
    expect(parsed.bookmarks).toEqual([{ path: 'a.pdf', page: 2, title: 'A' }]);
    expect(parsed.invertPages).toBe(false);
    expect(parsed.readingMode).toBe('scroll');
  });

  it('keeps night reading preference when present', () => {
    expect(parseReaderPluginData({ invertPages: true }).invertPages).toBe(true);
  });

  it('keeps page reading mode when present', () => {
    expect(parseReaderPluginData({ readingMode: 'page' }).readingMode).toBe(
      'page',
    );
    expect(parseReaderPluginData({ readingMode: 'flip' }).readingMode).toBe(
      'scroll',
    );
  });

  it('toggles bookmarks for a path and page', () => {
    const added = toggleBookmark([], {
      path: 'a.pdf',
      page: 4,
      title: 'A',
    });
    expect(hasBookmark(added, 'a.pdf', 4)).toBe(true);
    expect(
      toggleBookmark(added, { path: 'a.pdf', page: 4, title: 'A' }),
    ).toEqual([]);
  });
});
