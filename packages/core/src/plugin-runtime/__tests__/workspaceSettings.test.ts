import { describe, expect, it } from 'vitest';
import { createEmptyPluginAppApi, type PluginAppApi } from '../app';
import { createWorkspacePluginSettings } from '../workspaceSettings';

type Settings = { folder: string | null; mode: 'a' | 'b' };

const DEFAULTS: Settings = { folder: null, mode: 'a' };

function parse(raw: unknown): Partial<Settings> {
  const record = raw as Partial<Settings>;
  const parsed: Partial<Settings> = {};
  if (typeof record.folder === 'string') parsed.folder = record.folder;
  if (record.mode === 'a' || record.mode === 'b') parsed.mode = record.mode;
  return parsed;
}

/** 可切换工作区的假 app：每个 root 一份 data */
function fakeApp(initialRoot: string | null) {
  const files = new Map<string, Map<string, unknown>>();
  const listeners = new Set<() => void>();
  let root = initialRoot;
  const snapshot = () => ({
    localFolders: [],
    selectedFolderPath: null,
    workspaceLocalActive: root != null,
    workspaceRootPath: root,
  });
  const app: PluginAppApi = {
    ...createEmptyPluginAppApi('desktop'),
    getWorkspaceSnapshot: snapshot,
    subscribeWorkspace: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    loadPluginData: async id =>
      root ? (files.get(root)?.get(id) ?? null) : null,
    savePluginData: async (id, data) => {
      if (!root) throw new Error('No active workspace');
      if (!files.has(root)) files.set(root, new Map());
      files.get(root)!.set(id, JSON.parse(JSON.stringify(data)));
    },
  };
  return {
    app,
    files,
    switchTo(next: string | null) {
      root = next;
      for (const listener of listeners) listener();
    },
  };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('createWorkspacePluginSettings', () => {
  it('uses defaults for a workspace without data', async () => {
    const { app } = fakeApp('/ws1');
    const settings = createWorkspacePluginSettings({
      app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    await settings.whenReady();
    expect(settings.get()).toEqual(DEFAULTS);
  });

  it('keeps separate values per workspace', async () => {
    const env = fakeApp('/ws1');
    const settings = createWorkspacePluginSettings({
      app: env.app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    await settings.whenReady();
    settings.set({ folder: 'photos', mode: 'b' });
    await flush();
    expect(env.files.get('/ws1')?.get('p')).toEqual({
      folder: 'photos',
      mode: 'b',
    });

    env.switchTo('/ws2');
    expect(settings.get()).toEqual(DEFAULTS);
    await settings.whenReady();
    expect(settings.get()).toEqual(DEFAULTS);
    settings.set({ folder: 'docs' });
    await flush();

    env.switchTo('/ws1');
    await settings.whenReady();
    expect(settings.get()).toEqual({ folder: 'photos', mode: 'b' });
    expect(env.files.get('/ws2')?.get('p')).toEqual({
      folder: 'docs',
      mode: 'a',
    });
  });

  it('only keeps changes in memory without a workspace', async () => {
    const env = fakeApp(null);
    const settings = createWorkspacePluginSettings({
      app: env.app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    settings.set({ mode: 'b' });
    await flush();
    expect(settings.get().mode).toBe('b');
    expect(env.files.size).toBe(0);
  });

  it('drops invalid fields from disk data', async () => {
    const env = fakeApp('/ws1');
    env.files.set('/ws1', new Map([['p', { folder: 3, mode: 'b' }]]));
    const settings = createWorkspacePluginSettings({
      app: env.app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    await settings.whenReady();
    expect(settings.get()).toEqual({ folder: null, mode: 'b' });
  });

  it('notifies subscribers after set so views can refresh immediately', async () => {
    const { app } = fakeApp('/ws1');
    const settings = createWorkspacePluginSettings({
      app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    await settings.whenReady();
    const seen: Array<Settings['mode']> = [];
    settings.subscribe(() => seen.push(settings.get().mode));
    settings.set({ mode: 'b' });
    expect(settings.get().mode).toBe('b');
    expect(seen).toEqual(['b']);
    settings.dispose();
  });

  it('notifies subscribers after a workspace switch loads', async () => {
    const env = fakeApp('/ws1');
    env.files.set('/ws2', new Map([['p', { folder: 'x' }]]));
    const settings = createWorkspacePluginSettings({
      app: env.app,
      pluginId: 'p',
      defaults: DEFAULTS,
      parse,
    });
    await settings.whenReady();
    const seen: Array<string | null> = [];
    settings.subscribe(() => seen.push(settings.get().folder));
    env.switchTo('/ws2');
    await settings.whenReady();
    expect(seen).toEqual(['x']);
    settings.dispose();
  });
});
