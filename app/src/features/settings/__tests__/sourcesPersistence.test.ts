import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platforms/platform', () => ({
  getPlatform: () => 'web' as const,
}));

const entry = {
  id: 'src_1',
  label: 'owner/repo',
  pluginId: 'gitee',
  config: { owner: 'owner', repo: 'repo', token: 'tok' },
  createdAt: 1,
  updatedAt: 1,
};

describe('sources persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('migrates legacy localStorage into the sources file', async () => {
    localStorage.setItem('pixuli.sources.v3', JSON.stringify([entry]));
    localStorage.setItem('pixuli.selectedSourceId', 'src_1');

    const persistence = await import('../sourcesPersistence');
    const io = await import('../sourcesIo');
    const file = await persistence.loadSourcesFile();

    expect(file.items.map(item => item.id)).toEqual(['src_1']);
    expect(file.selectedSourceId).toBe('src_1');
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_SOURCES_FILE_KEY) ?? '{}',
    );
    expect(stored.kind).toBe('pixuli-sources');
    expect(stored.items[0].config.token).toBe('tok');
  });

  it('uses an existing sources file even when it is empty', async () => {
    localStorage.setItem('pixuli.sources.v3', JSON.stringify([entry]));
    const io = await import('../sourcesIo');
    localStorage.setItem(
      io.WEB_SOURCES_FILE_KEY,
      JSON.stringify({
        kind: 'pixuli-sources',
        schemaVersion: 1,
        selectedSourceId: null,
        items: [],
      }),
    );

    const persistence = await import('../sourcesPersistence');
    const file = await persistence.loadSourcesFile();
    expect(file.items).toEqual([]);
    // 旧键不再作为副本更新
    expect(
      JSON.parse(localStorage.getItem('pixuli.sources.v3') ?? 'null'),
    ).toEqual([entry]);
  });

  it('does not write later changes back to legacy localStorage', async () => {
    const persistence = await import('../sourcesPersistence');
    await persistence.loadSourcesFile();
    persistence.persistSources([entry], 'src_1');
    await persistence.whenSourcesPersisted();
    expect(localStorage.getItem('pixuli.sources.v3')).toBeNull();
    expect(localStorage.getItem('pixuli.selectedSourceId')).toBeNull();
  });

  it('writes later changes to the sources file', async () => {
    const persistence = await import('../sourcesPersistence');
    const io = await import('../sourcesIo');
    await persistence.loadSourcesFile();
    persistence.persistSources([entry], 'src_1');
    await persistence.whenSourcesPersisted();

    const stored = JSON.parse(
      localStorage.getItem(io.WEB_SOURCES_FILE_KEY) ?? '{}',
    );
    expect(stored.items.map((item: { id: string }) => item.id)).toEqual([
      'src_1',
    ]);
    expect(stored.selectedSourceId).toBe('src_1');
  });

  it('does not overwrite an unreadable sources file', async () => {
    const io = await import('../sourcesIo');
    localStorage.setItem(io.WEB_SOURCES_FILE_KEY, '{broken');
    localStorage.setItem('pixuli.sources.v3', JSON.stringify([entry]));

    const persistence = await import('../sourcesPersistence');
    const file = await persistence.loadSourcesFile();
    expect(file.items.map(item => item.id)).toEqual(['src_1']);

    persistence.persistSources([], null);
    await persistence.whenSourcesPersisted();
    expect(localStorage.getItem(io.WEB_SOURCES_FILE_KEY)).toBe('{broken');
    // 文件不可写时，变更暂存到旧键，下次读取仍能恢复
    expect(
      JSON.parse(localStorage.getItem('pixuli.sources.v3') ?? 'null'),
    ).toEqual([]);
  });

  it('hydrates the source store from the sources file', async () => {
    const io = await import('../sourcesIo');
    localStorage.setItem(
      io.WEB_SOURCES_FILE_KEY,
      JSON.stringify({
        kind: 'pixuli-sources',
        schemaVersion: 1,
        selectedSourceId: 'src_1',
        items: [entry],
      }),
    );
    const store = await import('../sourceStore');
    await store.hydrateSourceStore();
    expect(
      store.useSourceStore.getState().sources.map(item => item.id),
    ).toEqual(['src_1']);
    expect(store.useSourceStore.getState().selectedSourceId).toBe('src_1');
  });
});
