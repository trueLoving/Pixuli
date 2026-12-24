import { describe, expect, it } from 'vitest';
import type { LocalVault } from '@pixuli/core/vault';
import { saveNoteSnapshot, type NoteSaveSnapshot } from '../src/notesSave';

function memoryVault(initial: Record<string, string>) {
  const files = new Map(Object.entries(initial));
  const deleted = new Set<string>();
  const vault = {
    adapter: {
      readFile: async (path: string) => {
        const value = files.get(path);
        if (value === undefined || deleted.has(path)) {
          throw new Error(`missing ${path}`);
        }
        return new TextEncoder().encode(value);
      },
    },
    getByPath: async (path: string) => {
      if (!files.has(path)) return null;
      return {
        relativePath: path,
        deletedAt: deleted.has(path) ? 'deleted' : undefined,
      };
    },
    list: async () =>
      [...files.keys()].map(relativePath => ({
        relativePath,
        deletedAt: deleted.has(relativePath) ? 'deleted' : undefined,
      })),
    writeContent: async (path: string, data: Uint8Array) => {
      files.set(path, new TextDecoder().decode(data));
      return { relativePath: path };
    },
    renameFile: async (path: string, nextFileName: string) => {
      const dir = path.includes('/')
        ? path.slice(0, path.lastIndexOf('/') + 1)
        : '';
      const next = `${dir}${nextFileName}`;
      const value = files.get(path) ?? '';
      files.delete(path);
      files.set(next, value);
      return { relativePath: next };
    },
    importFile: async (source: File, path: string) => {
      const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(source);
      });
      files.set(path, text);
      return { relativePath: path };
    },
  };
  return { files, deleted, vault: vault as unknown as LocalVault };
}

function snapshot(
  vault: LocalVault,
  patch: Partial<NoteSaveSnapshot> = {},
): NoteSaveSnapshot {
  return {
    path: 'notes/a.md',
    body: 'edited',
    baseline: 'original',
    title: 'a.md',
    nameBaseline: 'a.md',
    vault,
    conflictCopyPath: null,
    ...patch,
  };
}

describe('saveNoteSnapshot', () => {
  it('writes local edits when the file on disk is unchanged', async () => {
    const { files, vault } = memoryVault({ 'notes/a.md': 'original' });
    const result = await saveNoteSnapshot(snapshot(vault), '冲突副本');
    expect(result.status).toBe('saved');
    expect(files.get('notes/a.md')).toBe('edited');
  });

  it('keeps saving after a local write when the baseline matches that write', async () => {
    const { files, vault } = memoryVault({ 'notes/a.md': 'edited' });
    const result = await saveNoteSnapshot(
      snapshot(vault, {
        body: 'edited again',
        baseline: 'edited',
      }),
      '冲突副本',
    );
    expect(result.status).toBe('saved');
    expect(files.get('notes/a.md')).toBe('edited again');
  });

  it('keeps an external change and saves local edits as a conflict copy', async () => {
    const { files, vault } = memoryVault({ 'notes/a.md': 'external' });
    const result = await saveNoteSnapshot(snapshot(vault), '冲突副本');
    expect(result.status).toBe('conflict-copy');
    expect(files.get('notes/a.md')).toBe('external');
    expect(result.conflictCopyPath).toBe('notes/a-冲突副本.md');
    expect(files.get(result.conflictCopyPath ?? '')).toBe('edited');
  });

  it('writes later edits to the existing conflict copy', async () => {
    const { files, vault } = memoryVault({
      'notes/a.md': 'external',
      'notes/a-冲突副本.md': 'edited',
    });
    const result = await saveNoteSnapshot(
      snapshot(vault, {
        body: 'edited again',
        baseline: 'edited',
        conflictCopyPath: 'notes/a-冲突副本.md',
      }),
      '冲突副本',
    );
    expect(result.status).toBe('conflict-copy');
    expect(files.get('notes/a.md')).toBe('external');
    expect(files.get('notes/a-冲突副本.md')).toBe('edited again');
    expect([...files.keys()]).toHaveLength(2);
  });

  it('saves local edits as a copy when the note was deleted on disk', async () => {
    const { files, deleted, vault } = memoryVault({ 'notes/a.md': 'original' });
    deleted.add('notes/a.md');
    const result = await saveNoteSnapshot(snapshot(vault), '冲突副本');
    expect(result.status).toBe('conflict-copy');
    expect(files.get(result.conflictCopyPath ?? '')).toBe('edited');
  });

  it('renames the note when only the title changed', async () => {
    const { files, vault } = memoryVault({ 'notes/a.md': 'original' });
    const result = await saveNoteSnapshot(
      snapshot(vault, {
        body: 'original',
        title: 'renamed',
      }),
      '冲突副本',
    );
    expect(result.status).toBe('saved');
    expect(result.path).toBe('notes/renamed.md');
    expect(files.get('notes/renamed.md')).toBe('original');
  });
});
