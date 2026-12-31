import { describe, expect, it, vi } from 'vitest';
import { findSearchOccurrences, searchPdfText } from '../search';

function mockDoc(pages: string[]) {
  return {
    numPages: pages.length,
    getPage: vi.fn(async (pageNumber: number) => ({
      getTextContent: async () => ({
        items: [{ str: pages[pageNumber - 1] }],
      }),
    })),
  };
}

describe('searchPdfText', () => {
  it('returns matching pages with snippets', async () => {
    const hits = await searchPdfText(
      mockDoc(['hello world', 'nothing', 'Hello again']) as never,
      'hello',
    );
    expect(hits.map(hit => hit.page)).toEqual([1, 3]);
    expect(hits[0]?.snippet.toLowerCase()).toContain('hello');
    expect(hits[0]?.occurrence).toBe(0);
  });

  it('returns every occurrence on the same page', async () => {
    const hits = await searchPdfText(
      mockDoc(['hello there hello']) as never,
      'hello',
    );
    expect(hits).toHaveLength(2);
    expect(hits.map(hit => hit.occurrence)).toEqual([0, 1]);
  });

  it('returns empty for blank query', async () => {
    await expect(
      searchPdfText(mockDoc(['hello']) as never, '  '),
    ).resolves.toEqual([]);
  });
});

describe('findSearchOccurrences', () => {
  it('finds case-insensitive indexes', () => {
    expect(findSearchOccurrences('Hello hello', 'HELLO')).toEqual([0, 6]);
  });
});
