import { describe, expect, it, vi } from 'vitest';
import { createLocalVault } from '../localVault';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import { createSyncEngine } from '../syncEngine';
import type { StorageProvider } from '../../plugins/types';

function createMockSyncProvider(
  overrides: Partial<StorageProvider> = {},
): StorageProvider {
  return {
    manifest: {
      id: 'mock',
      name: 'Mock',
      version: '1.0.0',
      capabilities: { list: true, upload: true, delete: true, sync: true },
    },
    configure: () => undefined,
    listAssets: async () => [],
    uploadAsset: async () => {
      throw new Error('not used');
    },
    deleteAsset: async () => undefined,
    getRawUrl: (path: string) => `https://example.test/${path}`,
    syncPull: async () => ({ items: [], nextCursor: 'cursor-1' }),
    syncPush: async () => undefined,
    getSyncCursor: async () => null,
    ...overrides,
  } as StorageProvider;
}

async function createTestContext() {
  const adapter = new MemoryWorkspaceAdapter('desktop');
  await adapter.pickRoot();
  const vault = createLocalVault(adapter);
  await vault.open();
  const syncPush = vi.fn(async () => undefined);
  const provider = createMockSyncProvider({ syncPush });
  const engine = createSyncEngine({
    vault,
    getBindings: () => [{ bindingId: 'binding-1', provider }],
  });
  return { engine, vault, adapter, provider, syncPush };
}

describe('createSyncEngine', () => {
  it('tracks enqueuePush in status', async () => {
    const onEnqueue = vi.fn();
    const { engine } = await createTestContext();
    const tracked = createSyncEngine({
      vault: (await createTestContext()).vault,
      getBindings: () => [
        {
          bindingId: 'binding-1',
          provider: createMockSyncProvider(),
        },
      ],
      onEnqueue,
    });

    await tracked.enqueuePush({
      type: 'upload',
      relativePath: 'images/a.jpg',
    });
    expect(onEnqueue).toHaveBeenCalledOnce();

    const status = await tracked.getStatus();
    expect(status.pendingPush).toBeGreaterThanOrEqual(1);
    expect(status.conflicts).toBe(0);
  });

  it('run push flushes pending local entries', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    const file = new File([new Uint8Array([1, 2, 3])], 'a.jpg', {
      type: 'image/jpeg',
    });
    await vault.importFile(file, 'images/a.jpg', { syncState: 'local-only' });

    const result = await engine.run({ direction: 'push' });
    expect(result.pushed).toBe(1);
    expect(syncPush).toHaveBeenCalledOnce();

    const entry = await vault.getByPath('images/a.jpg');
    expect(entry?.syncState).toBe('synced');
  });

  it('preview lists pending push items without pushing', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'local-only',
    });

    const preview = await engine.preview({ direction: 'push' });
    expect(preview.pendingPush).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relativePath: 'images/a.jpg',
          action: 'upload',
        }),
      ]),
    );
    expect(syncPush).not.toHaveBeenCalled();
  });

  it('run reports onProgress for push', async () => {
    const { engine, vault } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'local-only',
    });
    const events: Array<{ phase: string; completed: number; total: number }> =
      [];
    await engine.run({
      direction: 'push',
      onProgress: event => {
        events.push({
          phase: event.phase,
          completed: event.completed,
          total: event.total,
        });
      },
    });
    expect(events.some(e => e.phase === 'negotiate')).toBe(true);
    expect(events.some(e => e.phase === 'push' && e.total >= 1)).toBe(true);
    expect(events.some(e => e.phase === 'push' && e.completed >= 1)).toBe(true);
  });

  it('run push leaves already synced entries on the remote', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'binding-1',
    });
    await vault.importFile(new Uint8Array([4]), 'images/new.jpg', {
      syncState: 'local-only',
    });

    const result = await engine.run({ direction: 'push' });
    expect(result.pushed).toBe(1);
    expect(syncPush).toHaveBeenCalledOnce();
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      remotePath: string;
    }>;
    expect(pushedItems.map(item => item.remotePath)).toEqual([
      'images/new.jpg',
    ]);
  });

  it('run push can still overwrite the whole remote library', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'binding-1',
    });

    const result = await engine.run({
      direction: 'push',
      overwriteRemote: true,
    });
    expect(result.pushed).toBe(1);
    expect(syncPush).toHaveBeenCalledOnce();
  });

  it('run push sends metadata without rereading file bytes', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const syncPush = vi.fn(async () => undefined);
    const readFileBytes = vi.fn(async () => {
      throw new Error('should not read bytes');
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [
        {
          bindingId: 'binding-1',
          provider: createMockSyncProvider({ syncPush }),
        },
      ],
      readFileBytes,
    });
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'binding-1',
    });
    await vault.updateMetadata('images/a.jpg', { description: 'hello' });
    await engine.enqueuePush({
      type: 'metadata',
      relativePath: 'images/a.jpg',
    });
    await engine.enqueuePush({
      type: 'metadata',
      relativePath: 'images/a.jpg',
    });

    const result = await engine.run({ direction: 'push' });
    expect(result.errors).toHaveLength(0);
    expect(result.pushed).toBe(1);
    expect(readFileBytes).not.toHaveBeenCalled();
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
      file?: Uint8Array;
      metadata?: { description?: string };
    }>;
    expect(pushedItems).toEqual([
      expect.objectContaining({
        action: 'metadata',
        metadata: expect.objectContaining({ description: 'hello' }),
      }),
    ]);
    expect(pushedItems[0]?.file).toBeUndefined();
    expect((await vault.getByPath('images/a.jpg'))?.syncState).toBe('synced');
    expect(
      (await vault.getByPath('images/a.jpg'))?.contentDirty,
    ).toBeUndefined();
  });

  it('run push deletes old remote path and uploads after renameFile', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'notes/old.md', {
      name: 'old.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'notes/old.md',
      bindingId: 'binding-1',
    });
    await vault.renameFile('notes/old.md', 'new.md');
    await engine.enqueuePush({
      type: 'upload',
      relativePath: 'notes/new.md',
    });
    await engine.enqueuePush({
      type: 'delete',
      relativePath: 'notes/old.md',
      remotePath: 'notes/old.md',
    });

    const result = await engine.run({ direction: 'push' });
    expect(result.errors).toHaveLength(0);
    expect(result.pushed).toBe(2);
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
      remotePath: string;
      localRelativePath: string;
    }>;
    expect(pushedItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'delete',
          remotePath: 'notes/old.md',
          localRelativePath: 'notes/new.md',
        }),
        expect.objectContaining({
          action: 'upload',
          remotePath: 'notes/new.md',
          localRelativePath: 'notes/new.md',
        }),
      ]),
    );
    const entry = await vault.getByPath('notes/new.md');
    expect(entry?.syncState).toBe('synced');
    expect(entry?.remotePath).toBe('notes/new.md');
    expect(entry?.pendingRemoteDelete).toBeUndefined();
  });

  it('run push uploads bytes after writeContent without enqueue', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1, 2, 3]), 'notes/a.md', {
      name: 'a.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'notes/a.md',
      bindingId: 'binding-1',
    });
    const next = new TextEncoder().encode('# edited body');
    await vault.writeContent('notes/a.md', next);

    const result = await engine.run({ direction: 'push' });
    expect(result.errors).toHaveLength(0);
    expect(result.pushed).toBe(1);
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
      file?: Uint8Array;
    }>;
    expect(pushedItems).toEqual([
      expect.objectContaining({
        action: 'upload',
        file: next,
      }),
    ]);
    const entry = await vault.getByPath('notes/a.md');
    expect(entry?.syncState).toBe('synced');
    expect(entry?.contentDirty).toBeUndefined();
  });

  it('run push collapses repeated edits of one file into a single upload', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1]), 'images/a.jpg', {
      syncState: 'local-only',
    });
    await engine.enqueuePush({ type: 'upload', relativePath: 'images/a.jpg' });
    await engine.enqueuePush({
      type: 'metadata',
      relativePath: 'images/a.jpg',
    });
    await engine.enqueuePush({ type: 'upload', relativePath: 'images/a.jpg' });

    const result = await engine.run({ direction: 'push' });
    expect(result.pushed).toBe(1);
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
    }>;
    expect(pushedItems).toHaveLength(1);
    expect(pushedItems[0]?.action).toBe('upload');
  });

  it('run pull applies remote items and updates cursor', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();

    const remoteBytes = new Uint8Array([9, 9, 9]);
    const provider = createMockSyncProvider({
      syncPull: async () => ({
        items: [
          {
            remotePath: 'remote.jpg',
            action: 'add',
            contentHash: 'sha-remote',
            metadata: {
              name: 'remote.jpg',
              updatedAt: new Date().toISOString(),
              url: 'https://example.test/remote.jpg',
            },
          },
        ],
        nextCursor: 'cursor-2',
      }),
      getRawUrl: () => 'https://example.test/remote.jpg',
    });

    const fetchFn = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => remoteBytes.buffer,
    })) as unknown as typeof fetch;

    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
      fetch: fetchFn,
    });

    const result = await engine.run({ direction: 'pull' });
    expect(result.pulled).toBe(1);
    expect(result.errors).toHaveLength(0);

    const listed = await vault.list();
    expect(listed).toHaveLength(1);
    expect(listed[0].remotePath).toBe('remote.jpg');
    expect(listed[0].syncState).toBe('synced');

    const status = await engine.getStatus();
    expect(status.bindings['binding-1']?.cursor).toBe('cursor-2');
    expect(status.lastSyncAt).toBeTruthy();
  });

  it('run pull sends the stored cursor on the next sync', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const seen: Array<string | undefined> = [];
    const provider = createMockSyncProvider({
      syncPull: async options => {
        seen.push(options?.since);
        return { items: [], nextCursor: 'cursor-2' };
      },
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    await engine.run({ direction: 'pull' });
    await engine.run({ direction: 'both' });
    expect(seen).toEqual([undefined, 'cursor-2']);
  });

  it('run reports pull errors without silent failure', async () => {
    const { engine } = await createTestContext();
    const failing = createSyncEngine({
      vault: (await createTestContext()).vault,
      getBindings: () => [
        {
          bindingId: 'binding-1',
          provider: createMockSyncProvider({
            syncPull: async () => {
              throw new Error('network down');
            },
          }),
        },
      ],
    });

    const result = await failing.run({ direction: 'pull' });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toContain('network down');
  });

  it('run push skips never-synced tombstones without remote DELETE', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1]), 'images/gone.png', {
      name: 'gone.png',
      syncState: 'local-only',
    });
    await vault.softDelete('images/gone.png');
    await vault.importFile(new Uint8Array([2, 2]), '111/ts-Omnivuli.png', {
      name: 'Omnivuli.png',
      syncState: 'local-only',
    });

    const result = await engine.run({ direction: 'push' });
    expect(result.errors).toHaveLength(0);
    expect(result.pushed).toBe(1);
    expect(syncPush).toHaveBeenCalledOnce();
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
      remotePath: string;
    }>;
    expect(pushedItems.every(item => item.action !== 'delete')).toBe(true);
    expect(
      pushedItems.some(item => item.remotePath === '111/ts-Omnivuli.png'),
    ).toBe(true);
    expect(await vault.list({ includeDeleted: true })).toHaveLength(1);
  });

  it('pull removes a previously synced file that disappeared from the remote folder', async () => {
    const adapter = new MemoryWorkspaceAdapter('mobile');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    adapter.seedFile(
      'notes/gone.md',
      new TextEncoder().encode('deleted remotely'),
    );
    await vault.importFile('notes/gone.md', 'notes/gone.md', {
      name: 'gone.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'notes/gone.md',
      bindingId: 'binding-1',
    });
    await vault.importFile(new Uint8Array([1]), 'notes/local-only.md', {
      name: 'local-only.md',
      mimeType: 'text/markdown',
      syncState: 'local-only',
    });
    await vault.importFile(new Uint8Array([2]), 'notes/keep.md', {
      name: 'keep.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'notes/keep.md',
      bindingId: 'binding-1',
    });
    const remoteBytes = new TextEncoder().encode('keep');
    const tree = {
      version: 1 as const,
      revision: 'tree-after-delete',
      updatedAt: '2026-01-06T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-06T00:00:00.000Z' },
        notes: { revision: 'r-notes-2', updatedAt: '2026-01-06T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        if (options?.pathPrefix === 'notes') {
          return {
            items: [
              {
                remotePath: 'notes/keep.md',
                action: 'update' as const,
                metadata: {
                  name: 'keep.md',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                  url: 'https://example.test/notes/keep.md',
                },
              },
            ],
            folderKeys: [],
          };
        }
        return { items: [], folderKeys: ['notes'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });
    const { updateBindingSyncState } = await import('../syncPersistence');
    await updateBindingSyncState(adapter, 'binding-1', {
      treeRevision: 'tree-before-delete',
      cursor: 'tree-before-delete',
      lastSyncAt: '2026-01-01T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', dirty: false },
        notes: { revision: 'r-notes-1', dirty: false },
      },
    });

    const result = await engine.run({
      direction: 'pull',
      pullMode: 'all-dirty',
    });
    expect(result.errors).toEqual([]);
    expect(await vault.getByPath('notes/gone.md')).toBeNull();
    expect(await adapter.exists('notes/gone.md')).toBe(false);
    expect((await vault.getByPath('notes/keep.md'))?.syncState).toBe('synced');
    expect((await vault.getByPath('notes/local-only.md'))?.syncState).toBe(
      'local-only',
    );
    expect((await engine.getStatus('binding-1')).pendingPush).toBe(1);
  });

  it('pull removes a previously synced folder that disappeared from the remote tree', async () => {
    const adapter = new MemoryWorkspaceAdapter('mobile');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    adapter.seedFile('gone/a.md', new TextEncoder().encode('gone'));
    await vault.importFile('gone/a.md', 'gone/a.md', {
      name: 'a.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'gone/a.md',
      bindingId: 'binding-1',
    });
    const tree = {
      version: 1 as const,
      revision: 'tree-after-folder-delete',
      updatedAt: '2026-01-07T00:00:00.000Z',
      folders: {
        '': { revision: 'r-root-2', updatedAt: '2026-01-07T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async () => ({ items: [], folderKeys: [] }),
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });
    const { updateBindingSyncState } = await import('../syncPersistence');
    await updateBindingSyncState(adapter, 'binding-1', {
      treeRevision: 'tree-before-folder-delete',
      cursor: 'tree-before-folder-delete',
      lastSyncAt: '2026-01-01T00:00:00.000Z',
      folders: {
        '': { revision: 'r-root-1', dirty: false },
        gone: { revision: 'r-gone-1', dirty: false },
      },
    });

    const result = await engine.run({
      direction: 'pull',
      pullMode: 'all-dirty',
    });
    expect(result.errors).toEqual([]);
    expect(await vault.getByPath('gone/a.md')).toBeNull();
    expect(await vault.listFolders()).not.toContain('gone');
    expect((await engine.getStatus('binding-1')).pendingPush).toBe(0);
  });

  it('run push removes tombstone after successful remote delete', async () => {
    const { engine, vault, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1]), 'images/old.png', {
      name: 'old.png',
      syncState: 'synced',
      remotePath: 'images/old.png',
      bindingId: 'binding-1',
    });
    await vault.softDelete('images/old.png');

    const result = await engine.run({ direction: 'push' });
    expect(result.errors).toHaveLength(0);
    expect(result.pushed).toBe(1);
    const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
      action: string;
      remotePath: string;
    }>;
    expect(pushedItems).toEqual([
      expect.objectContaining({
        action: 'delete',
        remotePath: 'images/old.png',
      }),
    ]);
    expect(await vault.list({ includeDeleted: true })).toHaveLength(0);
  });

  it.each([false, true])(
    'restores a deleted file and uploads it (deletion already synced: %s)',
    async alreadySynced => {
      const { engine, vault, adapter, syncPush } = await createTestContext();
      const path = 'notes/restored.md';
      const data = new TextEncoder().encode('restored content');
      adapter.seedFile(path, data);
      await vault.importFile(path, path, {
        name: 'restored.md',
        tags: ['keep'],
        syncState: 'synced',
        remotePath: path,
        bindingId: 'binding-1',
      });
      await vault.softDelete(path);
      await engine.enqueuePush({ type: 'delete', relativePath: path });
      const deleted = (await vault.getByPath(path))!;
      if (alreadySynced) {
        await engine.run({ direction: 'push' });
        expect(await vault.getByPath(path)).toBeNull();
        syncPush.mockClear();
      }

      const restored = await vault.restoreFile!(path, data, {
        ...deleted,
      });
      await engine.enqueueRestore!(path);
      expect(restored.deletedAt).toBeUndefined();
      expect(restored.tags).toEqual(['keep']);
      expect(await adapter.readFile(path)).toEqual(data);
      await expect(vault.restoreFile!(path, data)).rejects.toThrow(
        'File already exists',
      );

      const preview = await engine.preview();
      expect(
        preview.pendingPush
          .filter(item => item.relativePath === path)
          .map(item => item.action),
      ).toEqual([alreadySynced ? 'upload' : 'update']);

      const result = await engine.run({ direction: 'push' });
      expect(result.errors).toHaveLength(0);
      const pushedItems = syncPush.mock.calls[0]?.[0] as Array<{
        action: string;
        remotePath: string;
      }>;
      expect(pushedItems).toEqual([
        expect.objectContaining({ action: 'upload', remotePath: path }),
      ]);
      expect((await vault.getByPath(path))?.deletedAt).toBeUndefined();
    },
  );

  it('run push uploads files synced to another binding', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const syncPushA = vi.fn(async () => undefined);
    const syncPushB = vi.fn(async () => undefined);
    const engine = createSyncEngine({
      vault,
      getBindings: () => [
        {
          bindingId: 'repo-a',
          provider: createMockSyncProvider({ syncPush: syncPushA }),
        },
        {
          bindingId: 'repo-b',
          provider: createMockSyncProvider({ syncPush: syncPushB }),
        },
      ],
    });
    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'repo-a',
    });

    const toA = await engine.run({ direction: 'push', bindingId: 'repo-a' });
    expect(toA.pushed).toBe(0);
    expect(syncPushA).not.toHaveBeenCalled();

    const toB = await engine.run({ direction: 'push', bindingId: 'repo-b' });
    expect(toB.pushed).toBe(1);
    expect(syncPushB).toHaveBeenCalledOnce();
    const pushed = syncPushB.mock.calls[0]?.[0] as Array<{
      remotePath: string;
    }>;
    expect(pushed.map(item => item.remotePath)).toEqual(['images/a.jpg']);
    expect((await vault.getByPath('images/a.jpg'))?.bindingId).toBe('repo-b');

    const status = await engine.getStatus('repo-a');
    expect(status.pendingPush).toBe(1);
    expect(status.bindings['repo-b']?.pendingPush).toBe(0);
  });

  it('run push keeps another binding queue item', async () => {
    const { engine, vault, adapter, syncPush } = await createTestContext();
    await vault.importFile(new Uint8Array([1]), 'images/a.jpg', {
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'binding-1',
    });
    await adapter.writeFile(
      '.pixuli/sync/queue.jsonl',
      new TextEncoder().encode(
        `${JSON.stringify({
          type: 'metadata',
          relativePath: 'images/a.jpg',
          bindingId: 'repo-b',
          enqueuedAt: '2026-01-01T00:00:00.000Z',
        })}\n`,
      ),
    );

    const result = await engine.run({
      direction: 'push',
      bindingId: 'binding-1',
    });
    expect(result.pushed).toBe(0);
    expect(syncPush).not.toHaveBeenCalled();
    const raw = new TextDecoder().decode(
      await adapter.readFile('.pixuli/sync/queue.jsonl'),
    );
    expect(raw).toContain('"bindingId":"repo-b"');
  });

  it('run pull skips when remote sync-tree revision matches local', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const syncPull = vi.fn(async () => ({ items: [] }));
    const tree = {
      version: 1 as const,
      revision: 'tree-1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      folders: {
        '': { revision: 'tree-1', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      syncPull,
      readSyncTree: async () => tree,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });
    await engine.run({ direction: 'pull' });
    const second = await engine.run({ direction: 'pull' });
    expect(second.skipped).toBe(true);
    expect(second.pulled).toBe(0);
    // 第二次协商命中后不应再 shallow pull
    expect(syncPull).toHaveBeenCalledTimes(1);
  });

  it('marks dirty folders and lazy-pulls on syncFolder', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(
      new File([new Uint8Array([9])], 'keep.jpg', { type: 'image/jpeg' }),
      'keep.jpg',
      { syncState: 'synced' },
    );
    const remoteBytes = new Uint8Array([1, 2, 3]);
    const pullCalls: Array<{ pathPrefix?: string; shallow?: boolean }> = [];
    const tree = {
      version: 1 as const,
      revision: 'tree-2',
      updatedAt: '2026-01-02T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-02T00:00:00.000Z' },
        images: { revision: 'r1', updatedAt: '2026-01-02T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        pullCalls.push({
          pathPrefix: options?.pathPrefix,
          shallow: options?.shallow,
        });
        if (options?.pathPrefix === 'images') {
          return {
            items: [
              {
                remotePath: 'images/a.jpg',
                action: 'add' as const,
                metadata: {
                  name: 'a.jpg',
                  updatedAt: '2026-01-02T00:00:00.000Z',
                  url: 'https://example.test/images/a.jpg',
                },
              },
            ],
            folderKeys: [],
          };
        }
        return { items: [], folderKeys: ['images'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    const negotiated = await engine.run({
      direction: 'pull',
      pathPrefix: '',
    });
    expect(negotiated.dirtyFolders).toContain('images');
    expect(await vault.listFolders()).toContain('images');
    expect((await vault.list()).map(entry => entry.relativePath)).toEqual([
      'keep.jpg',
    ]);

    const lazy = await engine.syncFolder('images', { direction: 'pull' });
    expect(lazy.pulled).toBe(1);
    expect(pullCalls.some(c => c.pathPrefix === 'images' && c.shallow)).toBe(
      true,
    );
    expect((await vault.getByPath('images/a.jpg'))?.syncState).toBe('synced');
    expect(await engine.listDirtyFolders()).not.toContain('images');
  });

  it('pullMode all-dirty pulls nested folders without entering them', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(
      new File([new Uint8Array([9])], 'keep.jpg', { type: 'image/jpeg' }),
      'keep.jpg',
      { syncState: 'synced' },
    );
    const remoteBytes = new Uint8Array([1, 2, 3]);
    const pullCalls: string[] = [];
    const tree = {
      version: 1 as const,
      revision: 'tree-all-dirty',
      updatedAt: '2026-01-02T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-02T00:00:00.000Z' },
        images: { revision: 'r1', updatedAt: '2026-01-02T00:00:00.000Z' },
        'images/trip': {
          revision: 'r2',
          updatedAt: '2026-01-02T00:00:00.000Z',
        },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        pullCalls.push(options?.pathPrefix ?? '');
        if (options?.pathPrefix === 'images/trip') {
          return {
            items: [
              {
                remotePath: 'images/trip/a.jpg',
                action: 'add' as const,
                metadata: {
                  name: 'a.jpg',
                  updatedAt: '2026-01-02T00:00:00.000Z',
                  url: 'https://example.test/images/trip/a.jpg',
                },
              },
            ],
            folderKeys: [],
          };
        }
        if (options?.pathPrefix === 'images') {
          return { items: [], folderKeys: ['images/trip'] };
        }
        return { items: [], folderKeys: ['images'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    const result = await engine.run({
      direction: 'pull',
      pullMode: 'all-dirty',
      pathPrefix: '',
    });
    expect(result.pulled).toBe(1);
    expect(result.dirtyFolders).toEqual([]);
    expect((await vault.getByPath('keep.jpg'))?.relativePath).toBe('keep.jpg');
    expect((await vault.getByPath('images/trip/a.jpg'))?.syncState).toBe(
      'synced',
    );
    expect(pullCalls).toEqual(['', 'images', 'images/trip']);
  });

  it('push removes a locally deleted folder from the remote tree so pull does not recreate it', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    let remoteTree = {
      version: 1 as const,
      revision: 'tree-1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-01T00:00:00.000Z' },
        empty: { revision: 'r1', updatedAt: '2026-01-01T00:00:00.000Z' },
        keep: { revision: 'r2', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    };
    const writeSyncTree = vi.fn(async (tree: typeof remoteTree) => {
      remoteTree = tree;
    });
    const provider = createMockSyncProvider({
      readSyncTree: async () => remoteTree,
      writeSyncTree,
      syncPull: async () => ({ items: [], folderKeys: [] }),
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    await engine.run({ direction: 'pull', pathPrefix: '' });
    expect(await vault.listFolders()).toEqual(
      expect.arrayContaining(['empty', 'keep']),
    );

    await vault.deleteFolder('empty');
    expect((await engine.getStatus('binding-1')).pendingPush).toBe(1);
    const preview = await engine.preview({ direction: 'push' });
    expect(preview.pendingPush).toEqual([
      { relativePath: 'empty/', action: 'delete' },
    ]);

    const pushed = await engine.run({ direction: 'push' });
    expect(pushed.errors).toEqual([]);
    expect(pushed.pushed).toBe(1);
    expect(Object.keys(remoteTree.folders).sort()).toEqual(['', 'keep']);
    expect((await engine.getStatus('binding-1')).pendingPush).toBe(0);

    await engine.run({ direction: 'pull', pathPrefix: '' });
    expect(await vault.listFolders()).not.toContain('empty');
    expect(await vault.listFolders()).toContain('keep');
  });

  it('pull does not recreate a deleted folder before it is pushed', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const tree = {
      version: 1 as const,
      revision: 'tree-1',
      updatedAt: '2026-01-01T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-01T00:00:00.000Z' },
        empty: { revision: 'r1', updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => ({ ...tree, revision: 'tree-2' }),
      syncPull: async () => ({ items: [], folderKeys: ['empty'] }),
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    await engine.run({ direction: 'pull', pathPrefix: '' });
    expect(await vault.listFolders()).toContain('empty');
    await vault.deleteFolder('empty');

    await engine.run({ direction: 'pull', pathPrefix: '' });
    await engine.syncFolder('', { direction: 'pull' });
    expect(await vault.listFolders()).not.toContain('empty');
  });

  it('downloads nested folder files when the workspace is empty', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    const remoteBytes = new Uint8Array([4, 5, 6]);
    const pullCalls: string[] = [];
    const tree = {
      version: 1 as const,
      revision: 'tree-nested',
      updatedAt: '2026-01-03T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-03T00:00:00.000Z' },
        images: { revision: 'r1', updatedAt: '2026-01-03T00:00:00.000Z' },
        'images/trip': {
          revision: 'r2',
          updatedAt: '2026-01-03T00:00:00.000Z',
        },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        pullCalls.push(options?.pathPrefix ?? '');
        if (options?.pathPrefix === 'images/trip') {
          return {
            items: [
              {
                remotePath: 'images/trip/a.jpg',
                action: 'add' as const,
                metadata: {
                  name: 'a.jpg',
                  updatedAt: '2026-01-03T00:00:00.000Z',
                  url: 'https://example.test/images/trip/a.jpg',
                },
              },
            ],
            folderKeys: [],
          };
        }
        if (options?.pathPrefix === 'images') {
          return { items: [], folderKeys: ['images/trip'] };
        }
        return { items: [], folderKeys: ['images'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    const negotiated = await engine.run({
      direction: 'pull',
      pathPrefix: '',
    });
    expect(negotiated.pulled).toBe(1);
    expect(negotiated.dirtyFolders).toEqual([]);
    expect(await vault.listFolders()).toEqual(
      expect.arrayContaining(['images', 'images/trip']),
    );
    expect((await vault.getByPath('images/trip/a.jpg'))?.syncState).toBe(
      'synced',
    );
    expect(pullCalls).toEqual(['', 'images', 'images/trip']);
  });

  it('run push refuses when remote sync-tree revision moved ahead', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(new Uint8Array([1]), 'a.jpg', {
      syncState: 'local-only',
    });
    const tree = {
      version: 1 as const,
      revision: 'tree-remote',
      updatedAt: '2026-01-05T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-05T00:00:00.000Z' },
      },
    };
    const syncPush = vi.fn(async () => undefined);
    const provider = createMockSyncProvider({
      syncPush,
      readSyncTree: async () => tree,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });
    // Seed local as having synced an older revision
    const { updateBindingSyncState } = await import('../syncPersistence');
    await updateBindingSyncState(adapter, 'binding-1', {
      treeRevision: 'tree-local-old',
      cursor: 'tree-local-old',
      lastSyncAt: '2026-01-01T00:00:00.000Z',
      folders: {},
    });

    const result = await engine.run({ direction: 'push' });
    expect(result.remoteAhead).toBe(true);
    expect(result.pushed).toBe(0);
    expect(syncPush).not.toHaveBeenCalled();
  });

  it('resetToRemote removes local-only files and clears the push queue', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(new Uint8Array([1]), 'images/keep.jpg', {
      syncState: 'synced',
      remotePath: 'images/keep.jpg',
      bindingId: 'binding-1',
    });
    await vault.importFile(new Uint8Array([2]), 'images/local-only.jpg', {
      syncState: 'local-only',
    });
    const remoteBytes = new Uint8Array([9, 9, 9]);
    const tree = {
      version: 1 as const,
      revision: 'tree-reset',
      updatedAt: '2026-01-03T00:00:00.000Z',
      folders: {
        '': { revision: 'r0', updatedAt: '2026-01-03T00:00:00.000Z' },
        images: { revision: 'r1', updatedAt: '2026-01-03T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        if (options?.pathPrefix === 'images') {
          return {
            items: [
              {
                remotePath: 'images/keep.jpg',
                action: 'add' as const,
                metadata: {
                  name: 'keep.jpg',
                  updatedAt: '2026-01-03T00:00:00.000Z',
                  url: 'https://example.test/images/keep.jpg',
                },
              },
            ],
            folderKeys: [],
          };
        }
        return { items: [], folderKeys: ['images'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });
    await engine.enqueuePush({
      type: 'upload',
      relativePath: 'images/local-only.jpg',
    });

    const result = await engine.resetToRemote();
    expect(result.errors).toHaveLength(0);
    expect(result.removed).toBeGreaterThanOrEqual(1);
    expect(
      (await vault.list()).map(entry => entry.relativePath).sort(),
    ).toEqual(['images/keep.jpg']);
    expect(await vault.getByPath('images/local-only.jpg')).toBeNull();
    const status = await engine.getStatus();
    expect(status.pendingPush).toBe(0);
    expect(status.conflicts).toBe(0);
  });

  it('resetToRemote overwrites pending-push local changes', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(new Uint8Array([1, 1, 1]), 'images/a.jpg', {
      syncState: 'pending-push',
      remotePath: 'images/a.jpg',
      bindingId: 'binding-1',
      name: 'local-name',
    });
    const remoteBytes = new Uint8Array([7, 7, 7]);
    const tree = {
      version: 1 as const,
      revision: 'tree-ow',
      updatedAt: '2026-01-04T00:00:00.000Z',
      folders: {
        images: { revision: 'r1', updatedAt: '2026-01-04T00:00:00.000Z' },
      },
    };
    const provider = createMockSyncProvider({
      readSyncTree: async () => tree,
      syncPull: async options => {
        if (options?.pathPrefix === 'images') {
          return {
            items: [
              {
                remotePath: 'images/a.jpg',
                action: 'add' as const,
                metadata: {
                  name: 'remote-name',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                  url: 'https://example.test/images/a.jpg',
                },
              },
            ],
            folderKeys: [],
          };
        }
        return { items: [], folderKeys: ['images'] };
      },
      downloadRemoteFile: async () => remoteBytes,
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    const result = await engine.resetToRemote();
    expect(result.errors).toHaveLength(0);
    const entry = await vault.getByPath('images/a.jpg');
    expect(entry?.syncState).toBe('synced');
    expect(entry?.name).toBe('remote-name');
    expect(await adapter.readFile('images/a.jpg')).toEqual(remoteBytes);
  });

  it('resetToRemote does not prune when pull fails', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.importFile(new Uint8Array([1]), 'solo.jpg', {
      syncState: 'local-only',
    });
    const provider = createMockSyncProvider({
      readSyncTree: async () => {
        throw new Error('network down');
      },
    });
    const engine = createSyncEngine({
      vault,
      getBindings: () => [{ bindingId: 'binding-1', provider }],
    });

    const result = await engine.resetToRemote();
    expect(result.errors.length).toBeGreaterThan(0);
    expect(await vault.getByPath('solo.jpg')).not.toBeNull();
  });
});
