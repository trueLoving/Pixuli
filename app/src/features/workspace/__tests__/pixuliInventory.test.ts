import { describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  buildPixuliTree,
  describePixuliPath,
  isPixuliTextPath,
  normalizePixuliPath,
} from '../pixuliInventory';
import {
  PIXULI_PREVIEW_LIMIT,
  loadPixuliInventory,
  readPixuliFilePreview,
} from '../pixuliInventoryLoad';
import type { WorkspaceAdapter } from '@pixuli/core/vault';

function adapterWithFiles(
  files: Record<string, string | Uint8Array>,
  options?: {
    exists?: (path: string) => boolean;
    listFiles?: (
      dir: string,
      listOptions?: { recursive?: boolean },
    ) => Promise<string[]> | string[];
  },
): WorkspaceAdapter {
  const paths = Object.keys(files);
  return {
    exists: async (path: string) =>
      options?.exists
        ? options.exists(path)
        : path in files || path === '.pixuli',
    listFiles: async (dir: string, listOptions?: { recursive?: boolean }) => {
      if (options?.listFiles) {
        return options.listFiles(dir, listOptions);
      }
      const prefix = dir ? `${dir.replace(/\/$/, '')}/` : '';
      return paths.filter(path => path === dir || path.startsWith(prefix));
    },
    readFile: async (path: string) => {
      const value = files[path];
      if (value == null) throw new Error(`missing ${path}`);
      return typeof value === 'string'
        ? new TextEncoder().encode(value)
        : value;
    },
  } as unknown as WorkspaceAdapter;
}

describe('normalizePixuliPath', () => {
  it('normalizes slashes and trims edges', () => {
    expect(normalizePixuliPath('\\.pixuli\\sync\\state.json\\')).toBe(
      '.pixuli/sync/state.json',
    );
    expect(normalizePixuliPath('/.pixuli/config.json/')).toBe(
      '.pixuli/config.json',
    );
  });
});

describe('describePixuliPath', () => {
  it('labels known workspace files and folders', () => {
    expect(describePixuliPath('.pixuli/config.json', 'file').key).toBe(
      'workspace.pixuliRole.config',
    );
    expect(describePixuliPath('.pixuli/index.json', 'file').key).toBe(
      'workspace.pixuliRole.index',
    );
    expect(describePixuliPath('.pixuli/access.json', 'file').key).toBe(
      'workspace.pixuliRole.access',
    );
    expect(describePixuliPath('.pixuli/settings.json', 'file').key).toBe(
      'workspace.pixuliRole.settings',
    );
    expect(describePixuliPath('.pixuli/plugins.json', 'file').key).toBe(
      'workspace.pixuliRole.plugins',
    );
    expect(describePixuliPath('.pixuli/folders.json', 'file').key).toBe(
      'workspace.pixuliRole.folders',
    );
    expect(describePixuliPath('.pixuli/sync/state.json', 'file').key).toBe(
      'workspace.pixuliRole.syncState',
    );
    expect(describePixuliPath('.pixuli/sync/queue.jsonl', 'file').key).toBe(
      'workspace.pixuliRole.syncQueue',
    );
    expect(describePixuliPath('.pixuli/sync/conflicts.json', 'file').key).toBe(
      'workspace.pixuliRole.syncConflicts',
    );
    expect(
      describePixuliPath('.pixuli/checkpoints/latest/meta.json', 'file').key,
    ).toBe('workspace.pixuliRole.checkpointMeta');
    expect(
      describePixuliPath('.pixuli/checkpoints/latest/index.json', 'file').key,
    ).toBe('workspace.pixuliRole.checkpointIndex');
    expect(describePixuliPath('.pixuli', 'dir').key).toBe(
      'workspace.pixuliRole.root',
    );
    expect(describePixuliPath('.pixuli/sync', 'dir').key).toBe(
      'workspace.pixuliRole.syncDir',
    );
    expect(describePixuliPath('.pixuli/trash', 'dir').key).toBe(
      'workspace.pixuliRole.trashDir',
    );
  });

  it('labels plugin data, checkpoint copies, trash, keep files, and unknown paths', () => {
    expect(
      describePixuliPath('.pixuli/plugins/ext.notes/data.json', 'file'),
    ).toEqual({
      key: 'workspace.pixuliRole.pluginData',
      params: { id: 'ext.notes' },
    });
    expect(
      describePixuliPath('.pixuli/plugins/ext.notes/cache.bin', 'file'),
    ).toEqual({
      key: 'workspace.pixuliRole.pluginFile',
      params: { id: 'ext.notes' },
    });
    expect(describePixuliPath('.pixuli/plugins/ext.notes', 'dir')).toEqual({
      key: 'workspace.pixuliRole.pluginDir',
      params: { id: 'ext.notes' },
    });
    expect(
      describePixuliPath('.pixuli/plugins/ext.notes/nested', 'dir').key,
    ).toBe('workspace.pixuliRole.pluginNestedDir');
    expect(
      describePixuliPath(
        '.pixuli/checkpoints/latest/files/images/a.jpg',
        'file',
      ).key,
    ).toBe('workspace.pixuliRole.checkpointFile');
    expect(
      describePixuliPath('.pixuli/checkpoints/latest/files/images', 'dir').key,
    ).toBe('workspace.pixuliRole.checkpointFilesDir');
    expect(describePixuliPath('.pixuli/trash/images/old.jpg', 'file').key).toBe(
      'workspace.pixuliRole.trashFile',
    );
    expect(describePixuliPath('.pixuli/images/.pixuli-keep', 'file').key).toBe(
      'workspace.pixuliRole.keep',
    );
    expect(describePixuliPath('.pixuli/extra.json', 'file').key).toBe(
      'workspace.pixuliRole.unknownFile',
    );
    expect(describePixuliPath('.pixuli/extra', 'dir').key).toBe(
      'workspace.pixuliRole.unknownDir',
    );
  });

  it('interpolates plugin ids in role copy', () => {
    expect(
      i18n.t('workspace.pixuliRole.pluginData', { id: 'ext.notes' }),
    ).toContain('ext.notes');
    expect(
      i18n.t('workspace.pixuliRole.pluginDir', { id: 'ext.notes' }),
    ).toContain('ext.notes');
  });
});

describe('buildPixuliTree', () => {
  it('nests files under parent folders and keeps empty folders', () => {
    const tree = buildPixuliTree(
      ['.pixuli/config.json', '.pixuli/plugins/ext.notes/data.json'],
      ['.pixuli/trash'],
    );
    expect(tree.path).toBe('.pixuli');
    expect(tree.children.map(node => node.name)).toEqual([
      'plugins',
      'trash',
      'config.json',
    ]);
    const plugins = tree.children.find(node => node.name === 'plugins');
    expect(plugins?.kind).toBe('dir');
    expect(plugins?.children[0]?.name).toBe('ext.notes');
    expect(plugins?.children[0]?.children[0]?.path).toBe(
      '.pixuli/plugins/ext.notes/data.json',
    );
    expect(tree.children.find(node => node.name === 'trash')?.children).toEqual(
      [],
    );
  });

  it('infers nested folders from file paths and ignores unrelated roots', () => {
    const tree = buildPixuliTree(
      [
        'images/a.jpg',
        '.pixuli/checkpoints/latest/files/images/a.jpg',
        '.pixuli\\sync\\state.json',
      ],
      ['.pixuli/checkpoints'],
    );
    const checkpoints = tree.children.find(node => node.name === 'checkpoints');
    const latest = checkpoints?.children.find(node => node.name === 'latest');
    const files = latest?.children.find(node => node.name === 'files');
    expect(files?.children[0]?.name).toBe('images');
    expect(files?.children[0]?.children[0]?.path).toBe(
      '.pixuli/checkpoints/latest/files/images/a.jpg',
    );
    expect(tree.children.some(node => node.name === 'images')).toBe(false);
    expect(
      tree.children
        .find(node => node.name === 'sync')
        ?.children.map(node => node.name),
    ).toEqual(['state.json']);
  });

  it('treats a listed directory path as a folder when it prefixes other files', () => {
    const tree = buildPixuliTree([
      '.pixuli/sync',
      '.pixuli/sync/state.json',
      '.pixuli/config.json',
    ]);
    const sync = tree.children.find(node => node.name === 'sync');
    expect(sync?.kind).toBe('dir');
    expect(sync?.children.map(node => node.name)).toEqual(['state.json']);
  });
});

describe('isPixuliTextPath', () => {
  it('accepts text and structured files', () => {
    expect(isPixuliTextPath('.pixuli/config.json')).toBe(true);
    expect(isPixuliTextPath('.pixuli/sync/queue.jsonl')).toBe(true);
    expect(isPixuliTextPath('.pixuli/notes.MD')).toBe(true);
    expect(isPixuliTextPath('.pixuli/checkpoints/latest/files/a.jpg')).toBe(
      false,
    );
  });
});

describe('loadPixuliInventory', () => {
  it('walks nested folders, including an empty directory', async () => {
    const files = new Set([
      '.pixuli/config.json',
      '.pixuli/plugins/ext.notes/data.json',
    ]);
    const dirs = new Map<string, string[]>([
      ['.pixuli', ['.pixuli/config.json', '.pixuli/plugins', '.pixuli/trash']],
      ['.pixuli/plugins', ['.pixuli/plugins/ext.notes']],
      ['.pixuli/plugins/ext.notes', ['.pixuli/plugins/ext.notes/data.json']],
      ['.pixuli/trash', []],
    ]);
    const adapter = {
      exists: async (path: string) => path === '.pixuli',
      listFiles: async (dir: string, options?: { recursive?: boolean }) => {
        if (options?.recursive) return [...files];
        return dirs.get(dir) ?? [];
      },
    } as unknown as WorkspaceAdapter;

    const tree = await loadPixuliInventory(adapter);
    expect(tree?.children.map(node => node.name)).toEqual([
      'plugins',
      'trash',
      'config.json',
    ]);
    expect(
      tree?.children.find(node => node.name === 'plugins')?.children[0]
        ?.children[0]?.role.params,
    ).toEqual({ id: 'ext.notes' });
  });

  it('infers nested folders when listings only return files', async () => {
    const adapter = adapterWithFiles(
      {
        '.pixuli/config.json': '{}',
        '.pixuli/sync/state.json': '{}',
        '.pixuli/plugins/ext.notes/data.json': '{}',
      },
      {
        exists: () => false,
        listFiles: async (_dir, options) => {
          if (!options?.recursive) {
            return [
              '.pixuli/config.json',
              '.pixuli/sync/state.json',
              '.pixuli/plugins/ext.notes/data.json',
            ];
          }
          return [
            '.pixuli/config.json',
            '.pixuli/sync/state.json',
            '.pixuli/plugins/ext.notes/data.json',
          ];
        },
      },
    );

    const tree = await loadPixuliInventory(adapter);
    expect(tree?.children.map(node => node.name)).toEqual([
      'plugins',
      'sync',
      'config.json',
    ]);
    expect(
      tree?.children.find(node => node.name === 'sync')?.children[0]?.path,
    ).toBe('.pixuli/sync/state.json');
  });

  it('returns null when .pixuli is missing', async () => {
    const adapter = adapterWithFiles(
      {},
      {
        exists: () => false,
        listFiles: async () => [],
      },
    );
    expect(await loadPixuliInventory(adapter)).toBeNull();
  });

  it('drops directory paths mixed into a recursive listing', async () => {
    const adapter = adapterWithFiles(
      { '.pixuli/sync/state.json': '{}', '.pixuli/config.json': '{}' },
      {
        listFiles: async (dir, options) => {
          if (options?.recursive) {
            return [
              '.pixuli/sync',
              '.pixuli/sync/state.json',
              '.pixuli/config.json',
            ];
          }
          if (dir === '.pixuli') {
            return ['.pixuli/sync', '.pixuli/config.json'];
          }
          if (dir === '.pixuli/sync') return ['.pixuli/sync/state.json'];
          return [];
        },
      },
    );
    const tree = await loadPixuliInventory(adapter);
    expect(tree?.children.find(node => node.name === 'sync')?.kind).toBe('dir');
    expect(
      tree?.children.find(node => node.name === 'sync')?.children[0]?.kind,
    ).toBe('file');
  });

  it('throws when the folder exists but listing fails', async () => {
    const adapter = {
      exists: async () => true,
      listFiles: async () => {
        throw new Error('denied');
      },
    } as unknown as WorkspaceAdapter;
    await expect(loadPixuliInventory(adapter)).rejects.toThrow(
      'pixuli-list-failed',
    );
  });
});

describe('readPixuliFilePreview', () => {
  it('pretty-prints json and hides secret fields', async () => {
    const adapter = adapterWithFiles({
      '.pixuli/config.json': JSON.stringify({
        bindings: [{ config: { token: 'secret-token', owner: 'me' } }],
      }),
    });
    const preview = await readPixuliFilePreview(adapter, '.pixuli/config.json');
    expect(preview.text).toContain('"token": "***"');
    expect(preview.text).toContain('"owner": "me"');
    expect(preview.text).not.toContain('secret-token');
    expect(preview.truncated).toBe(false);
  });

  it('hides secrets in jsonl and unparsable json', async () => {
    const adapter = adapterWithFiles({
      '.pixuli/sync/queue.jsonl':
        '{"path":"a.jpg","token":"queue-secret"}\n{"path":"b.jpg"}\n',
      '.pixuli/config.json': '{"token":"broken-secret","owner":"me"',
    });
    const queue = await readPixuliFilePreview(
      adapter,
      '.pixuli/sync/queue.jsonl',
    );
    expect(queue.text).toContain('"token": "***"');
    expect(queue.text).not.toContain('queue-secret');
    expect(queue.text).toContain('"path": "b.jpg"');

    const broken = await readPixuliFilePreview(adapter, '.pixuli/config.json');
    expect(broken.text).toContain('"token":"***"');
    expect(broken.text).not.toContain('broken-secret');
    expect(broken.text).toContain('"owner":"me"');
  });

  it('truncates long files and still hides secrets in the visible prefix', async () => {
    const secret = 'truncated-secret-value';
    const body = `{"token":"${secret}","pad":"${'x'.repeat(PIXULI_PREVIEW_LIMIT)}"}`;
    const adapter = adapterWithFiles({
      '.pixuli/config.json': body,
    });
    const preview = await readPixuliFilePreview(adapter, '.pixuli/config.json');
    expect(preview.truncated).toBe(true);
    expect(preview.text).not.toContain(secret);
    expect(preview.text).toContain('***');
  });

  it('hides binary files', async () => {
    const adapter = adapterWithFiles({
      '.pixuli/blob.bin': new Uint8Array([0x89, 0x00, 0x01]),
    });
    const preview = await readPixuliFilePreview(adapter, '.pixuli/blob.bin');
    expect(preview.text).toBeNull();
  });
});
