import { describe, expect, it } from 'vitest';
import { filterPdfAssets, isPdfAsset, listPdfAssets } from '../library';

describe('reader library', () => {
  it('detects pdf by mime or extension', () => {
    expect(isPdfAsset({ name: 'a.PDF' })).toBe(true);
    expect(isPdfAsset({ mimeType: 'application/pdf', name: 'a.bin' })).toBe(
      true,
    );
    expect(isPdfAsset({ name: 'note.md' })).toBe(false);
  });

  it('lists and sorts pdf assets', () => {
    const listed = listPdfAssets([
      {
        name: 'zeta.pdf',
        relativePath: 'docs/zeta.pdf',
        mimeType: 'application/pdf',
        size: 2,
        updatedAt: '2026-01-02',
      },
      {
        name: 'alpha.pdf',
        relativePath: 'alpha.pdf',
        size: 1,
        updatedAt: '2026-01-01',
      },
      {
        name: 'skip.md',
        relativePath: 'skip.md',
        mimeType: 'text/markdown',
      },
      {
        name: 'gone.pdf',
        relativePath: 'gone.pdf',
        deletedAt: '2026-01-03',
      },
    ]);
    expect(listed.map(item => item.name)).toEqual(['alpha.pdf', 'zeta.pdf']);
  });

  it('filters by name or path', () => {
    const assets = listPdfAssets([
      { name: 'Alpha.pdf', relativePath: 'books/Alpha.pdf' },
      { name: 'Beta.pdf', relativePath: 'notes/Beta.pdf' },
    ]);
    expect(filterPdfAssets(assets, 'note').map(item => item.name)).toEqual([
      'Beta.pdf',
    ]);
  });
});
