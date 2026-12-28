import { describe, expect, it, vi } from 'vitest';
import { searchPdfText } from '../search';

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
  });

  it('returns empty for blank query', async () => {
    await expect(
      searchPdfText(mockDoc(['hello']) as never, '  '),
    ).resolves.toEqual([]);
  });
});
