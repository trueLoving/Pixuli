import { describe, expect, it } from 'vitest';
import {
  buildMergedMarkdown,
  collectMergeSources,
  defaultMergeTargetFolder,
  mergeNotesToFile,
  normalizeMergeContent,
  parseMonth,
} from '../src/notesMerge';

describe('notesMerge', () => {
  it('collects dated daily notes for a month, newest first', () => {
    const sources = collectMergeSources(
      [
        '人生记录/10-Daily/2026-04-01.md',
        '人生记录/10-Daily/2026-04-30.md',
        '人生记录/10-Daily/2026-05-01.md',
        '人生记录/10-Daily/notes.md',
        '人生记录/10-Daily/nested/2026-04-02.md',
      ],
      '人生记录/10-Daily',
      '2026-04',
    );
    expect(sources.map(item => item.heading)).toEqual([
      '2026-04-30',
      '2026-04-01',
    ]);
  });

  it('merges every markdown file in the folder when month is empty', () => {
    const sources = collectMergeSources(
      ['notes/b.md', 'notes/a.md', 'notes/sub/c.md'],
      'notes',
    );
    expect(sources.map(item => item.path)).toEqual([
      'notes/a.md',
      'notes/b.md',
    ]);
  });

  it('strips a repeated date heading and joins blocks like the review script', () => {
    expect(
      normalizeMergeContent('## 2026-04-01\n\nhello\n', '2026-04-01'),
    ).toBe('hello');
    expect(
      buildMergedMarkdown([
        { heading: '2026-04-30', content: 'later' },
        { heading: '2026-04-01', content: '' },
      ]),
    ).toBe('## 2026-04-30\n\nlater\n\n---\n\n## 2026-04-01\n');
  });

  it('suggests 20-Review when merging 10-Daily', () => {
    expect(
      defaultMergeTargetFolder('人生记录/10-Daily', [
        '人生记录',
        '人生记录/10-Daily',
        '人生记录/20-Review',
      ]),
    ).toBe('人生记录/20-Review');
    expect(parseMonth('2026-13')).toBeNull();
    expect(parseMonth('2026-04')).toBe('2026-04');
  });

  it('writes a merged file and overwrites only when asked', async () => {
    const files = new Map<string, string>([
      ['daily/2026-04-01.md', 'one'],
      ['daily/2026-04-02.md', '## 2026-04-02\n\ntwo'],
    ]);
    const vault = {
      adapter: {
        readFile: async (path: string) => {
          const value = files.get(path);
          if (value === undefined) throw new Error(`missing ${path}`);
          return new TextEncoder().encode(value);
        },
        writeFile: async (path: string, data: Uint8Array) => {
          files.set(path, new TextDecoder().decode(data));
        },
      },
      getByPath: async (path: string) =>
        files.has(path) ? { relativePath: path } : null,
      createFolder: async () => undefined,
      importFile: async (source: string, path: string) => {
        files.set(path, files.get(source) ?? '');
        return { relativePath: path };
      },
      writeContent: async (path: string, data: Uint8Array) => {
        files.set(path, new TextDecoder().decode(data));
        return { relativePath: path };
      },
    };

    const sources = collectMergeSources([...files.keys()], 'daily', '2026-04');
    await expect(
      mergeNotesToFile({
        vault: vault as never,
        sources,
        outputPath: 'review/2026-04.md',
      }),
    ).resolves.toEqual({ path: 'review/2026-04.md', count: 2 });
    expect(files.get('review/2026-04.md')).toBe(
      '## 2026-04-02\n\ntwo\n\n---\n\n## 2026-04-01\n\none\n',
    );
    expect(files.has('daily/2026-04-01.md')).toBe(true);

    await expect(
      mergeNotesToFile({
        vault: vault as never,
        sources,
        outputPath: 'review/2026-04.md',
      }),
    ).rejects.toThrow(/already exists/);
  });
});
