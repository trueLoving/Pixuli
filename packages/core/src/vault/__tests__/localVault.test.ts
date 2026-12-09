import { describe, expect, it } from 'vitest';
import { WORKSPACE_PATHS } from '../paths';
import { createLocalVault } from '../localVault';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import { decodeJson } from '../utils';

describe('MemoryWorkspaceAdapter', () => {
  it('reads and writes files after pickRoot', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    expect(adapter.isReady()).toBe(false);
    await adapter.pickRoot();
    await adapter.writeFile('images/a.jpg', new Uint8Array([1, 2, 3]));
    const data = await adapter.readFile('images/a.jpg');
    expect(data).toEqual(new Uint8Array([1, 2, 3]));
    expect(await adapter.listFiles('images')).toEqual(['images/a.jpg']);
  });
});

describe('createLocalVault', () => {
  it('open initializes config and index', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    const config = vault.getConfig();
    expect(config.schemaVersion).toBe(1);
    expect(config.workspaceId).toBeTruthy();
    expect(await adapter.exists(WORKSPACE_PATHS.config)).toBe(true);
    expect(await adapter.exists(WORKSPACE_PATHS.index)).toBe(true);
  });

  it('importFile adds entry and persists index', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    const file = new File([new Uint8Array([9, 9, 9])], 'photo.jpg', {
      type: 'image/jpeg',
    });
    const entry = await vault.importFile(file, 'images/photo.jpg', {
      tags: ['test'],
      width: 100,
      height: 80,
    });

    expect(entry.relativePath).toBe('images/photo.jpg');
    expect(entry.tags).toEqual(['test']);
    expect(entry.syncState).toBe('local-only');

    const listed = await vault.list();
    expect(listed).toHaveLength(1);
    expect(listed[0].name).toBe('photo.jpg');

    const raw = await adapter.readFile(WORKSPACE_PATHS.index);
    const persisted = decodeJson<{ entries: unknown[] }>(raw);
    expect(persisted.entries).toHaveLength(1);
  });

  it('writeContent updates bytes, size and pending-push', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    const file = new File([new TextEncoder().encode('# hi')], 'note.md', {
      type: 'text/markdown',
    });
    await vault.importFile(file, 'images/note.md', {
      mimeType: 'text/markdown',
    });
    await vault.updateSyncMeta('images/note.md', { syncState: 'synced' });

    const next = new TextEncoder().encode('# edited');
    const entry = await vault.writeContent('images/note.md', next);
    expect(entry.size).toBe(next.byteLength);
    expect(entry.syncState).toBe('pending-push');
    expect(entry.contentDirty).toBe(true);
    expect(await adapter.readFile('images/note.md')).toEqual(next);
  });

  it('updateMetadata and softDelete update index', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    adapter.seedFile('images/x.png', new Uint8Array(10));
    await vault.importFile('images/x.png', 'images/x.png');

    const updated = await vault.updateMetadata('images/x.png', {
      description: 'hello',
      tags: ['a'],
    });
    expect(updated.description).toBe('hello');

    await vault.softDelete('images/x.png');
    expect(await vault.list()).toHaveLength(0);
    const deleted = await vault.getByPath('images/x.png');
    expect(deleted?.deletedAt).toBeTruthy();
    expect((await vault.list({ includeDeleted: true })).length).toBe(1);
  });

  it('list supports pathPrefix and shallow', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.importFile(
      new File([new Uint8Array([1])], 'a.jpg', { type: 'image/jpeg' }),
      'images/a.jpg',
    );
    await vault.importFile(
      new File([new Uint8Array([2])], 'b.jpg', { type: 'image/jpeg' }),
      'images/trip/b.jpg',
    );
    await vault.importFile(
      new File([new Uint8Array([3])], 'root.jpg', { type: 'image/jpeg' }),
      'root.jpg',
    );

    const rootShallow = await vault.list({ shallow: true });
    expect(rootShallow.map(e => e.relativePath)).toEqual(['root.jpg']);

    const shallow = await vault.list({ pathPrefix: 'images', shallow: true });
    expect(shallow.map(e => e.relativePath)).toEqual(['images/a.jpg']);

    const deep = await vault.list({ pathPrefix: 'images', shallow: false });
    expect(deep.map(e => e.relativePath).sort()).toEqual([
      'images/a.jpg',
      'images/trip/b.jpg',
    ]);
  });

  it('listPage reports total and applies limit', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.importFile(
      new File([new Uint8Array([1])], 'a.jpg', { type: 'image/jpeg' }),
      'images/a.jpg',
    );
    await vault.importFile(
      new File([new Uint8Array([2])], 'b.jpg', { type: 'image/jpeg' }),
      'images/b.jpg',
    );
    await vault.importFile(
      new File([new Uint8Array([3])], 'c.jpg', { type: 'image/jpeg' }),
      'docs/c.jpg',
    );

    const page = await vault.listPage({ limit: 2 });
    expect(page.total).toBe(3);
    expect(page.entries).toHaveLength(2);

    const folder = await vault.listPage({
      pathPrefix: 'images',
      shallow: true,
    });
    expect(folder.total).toBe(2);
    expect(folder.entries).toHaveLength(2);
  });

  it('updateSyncMeta updates sync fields', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    const file = new File([new Uint8Array([1])], 'a.jpg', {
      type: 'image/jpeg',
    });
    await vault.importFile(file, 'images/a.jpg');

    const updated = await vault.updateSyncMeta('images/a.jpg', {
      syncState: 'synced',
      remotePath: 'a.jpg',
      bindingId: 'source-1',
    });

    expect(updated.syncState).toBe('synced');
    expect(updated.remotePath).toBe('a.jpg');
    expect(updated.bindingId).toBe('source-1');

    const listed = await vault.list();
    expect(listed[0].syncState).toBe('synced');
    expect(listed[0].remotePath).toBe('a.jpg');
  });

  it('upsertBindings merges bindings by id', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    const first = await vault.upsertBindings([
      {
        id: 'source-1',
        label: 'GitHub',
        pluginId: 'github',
        configRoot: 'root',
        config: { owner: 'a', repo: 'b', token: 't', path: 'images' },
      },
    ]);
    expect(first.bindings).toHaveLength(1);
    expect(first.bindings[0].label).toBe('GitHub');

    const second = await vault.upsertBindings([
      {
        id: 'source-1',
        label: 'GitHub updated',
        pluginId: 'github',
        configRoot: 'photos',
        config: { owner: 'a', repo: 'b', token: 't', path: 'photos' },
      },
      {
        id: 'source-2',
        label: 'Gitee',
        pluginId: 'gitee',
        configRoot: 'img',
        config: { owner: 'x', repo: 'y', token: 't', path: 'img' },
      },
    ]);
    expect(second.bindings).toHaveLength(2);
    expect(second.bindings.find(item => item.id === 'source-1')?.label).toBe(
      'GitHub updated',
    );

    const reopened = createLocalVault(adapter);
    await reopened.open();
    expect(reopened.getConfig().bindings).toHaveLength(2);
  });

  it('upsertBindings replace removes stale bindings', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.upsertBindings([
      {
        id: 'source-1',
        label: 'GitHub',
        pluginId: 'github',
        configRoot: 'root',
        config: { owner: 'a', repo: 'b', token: 't', path: 'images' },
      },
      {
        id: 'source-2',
        label: 'Gitee',
        pluginId: 'gitee',
        configRoot: 'img',
        config: { owner: 'x', repo: 'y', token: 't', path: 'img' },
      },
    ]);
    expect(vault.getConfig().bindings).toHaveLength(2);

    const replaced = await vault.upsertBindings(
      [
        {
          id: 'source-1',
          label: 'GitHub only',
          pluginId: 'github',
          configRoot: 'photos',
          config: { owner: 'a', repo: 'b', token: 't', path: 'photos' },
        },
      ],
      { replace: true },
    );
    expect(replaced.bindings).toHaveLength(1);
    expect(replaced.bindings[0].label).toBe('GitHub only');
  });

  it('scan discovers files under images/', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    adapter.seedFile('images/new/shot.webp', new Uint8Array(4));
    adapter.seedFile('images/doc.pdf', new Uint8Array(8));
    const added = await vault.scan();
    expect(added).toBe(2);
    const listed = await vault.list();
    expect(listed).toHaveLength(2);
    expect(listed.find(item => item.name === 'shot.webp')?.mimeType).toBe(
      'image/webp',
    );
    expect(listed.find(item => item.name === 'doc.pdf')?.mimeType).toBe(
      'application/pdf',
    );
  });

  it('createFolder / renameFolder / deleteFolder / moveFile are local-only', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.createFolder('images/album');
    expect(await vault.listFolders()).toEqual(
      expect.arrayContaining(['images', 'images/album']),
    );

    const file = new File([new Uint8Array([1, 2])], 'a.jpg', {
      type: 'image/jpeg',
    });
    await vault.importFile(file, 'images/album/a.jpg');
    await vault.moveFile('images/album/a.jpg', 'images');
    expect((await vault.getByPath('images/a.jpg'))?.relativePath).toBe(
      'images/a.jpg',
    );

    await vault.renameFolder('images/album', 'images/renamed');
    expect(await vault.listFolders()).toContain('images/renamed');

    const deleted = await vault.deleteFolder('images');
    expect(deleted).toBeGreaterThanOrEqual(1);
    expect(await vault.list()).toHaveLength(0);
  });

  it('moveFile aligns name to basename (D2.11)', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();
    await vault.createFolder('images/album');

    const file = new File([new Uint8Array([1, 2, 3])], 'doc.pdf', {
      type: 'application/pdf',
    });
    await vault.importFile(
      file,
      'images/album/1794097253903-Academic Reading.pdf',
      {
        name: 'Academic Reading',
        mimeType: 'application/pdf',
      },
    );

    const moved = await vault.moveFile(
      'images/album/1794097253903-Academic Reading.pdf',
      'images',
    );
    expect(moved.relativePath).toBe(
      'images/1794097253903-Academic Reading.pdf',
    );
    expect(moved.name).toBe('1794097253903-Academic Reading.pdf');

    const listed = await vault.getByPath(
      'images/1794097253903-Academic Reading.pdf',
    );
    expect(listed?.name).toBe('1794097253903-Academic Reading.pdf');
  });

  it('renameFile updates path, name, and pendingRemoteDelete', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.importFile(new Uint8Array([1, 2, 3]), 'notes/draft.md', {
      name: 'draft.md',
      mimeType: 'text/markdown',
      syncState: 'synced',
      remotePath: 'notes/draft.md',
      bindingId: 'binding-1',
    });

    const renamed = await vault.renameFile('notes/draft.md', 'published.md');
    expect(renamed.relativePath).toBe('notes/published.md');
    expect(renamed.name).toBe('published.md');
    expect(renamed.pendingRemoteDelete).toBe('notes/draft.md');
    expect(renamed.remotePath).toBeUndefined();
    expect(renamed.syncState).toBe('pending-push');
    expect(await adapter.exists('notes/published.md')).toBe(true);
    expect(await adapter.exists('notes/draft.md')).toBe(false);

    const again = await vault.renameFile('notes/published.md', 'final-name.md');
    expect(again.relativePath).toBe('notes/final-name.md');
    expect(again.pendingRemoteDelete).toBe('notes/draft.md');
  });
});
