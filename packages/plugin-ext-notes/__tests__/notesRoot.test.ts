/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  createMemoryPluginSettingsHost,
  type PluginApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { loadNotesPluginData } from '../src/bookmarks';
import {
  DEFAULT_ROOT,
  PLUGIN_ID,
  ROOT_SETTING_KEY,
  ROOT_STORAGE_KEY,
} from '../src/helpers';
import {
  applyNotesRoot,
  resolveNotesWorkspaceRoot,
  subscribeNotesRoot,
} from '../src/notesRoot';

function memoryApp(options?: {
  workspace?: string | null;
  folders?: string[];
}): PluginAppApi & { store: Map<string, unknown>; created: string[] } {
  const store = new Map<string, unknown>();
  const created: string[] = [];
  const workspace =
    options && 'workspace' in options ? options.workspace : '/vault';
  const app = {
    ...createEmptyPluginAppApi('desktop'),
    store,
    created,
    getWorkspaceSnapshot: () => ({
      localFolders: options?.folders ?? [],
      selectedFolderPath: null,
      workspaceLocalActive: Boolean(workspace),
      workspaceRootPath: workspace,
    }),
    loadPluginData: async (id: string) => store.get(id) ?? null,
    savePluginData: async (id: string, data: unknown) => {
      store.set(id, data);
    },
    getVault: () =>
      ({
        listFolders: async () => options?.folders ?? [],
        createFolder: async (dir: string) => {
          created.push(dir);
        },
      }) as ReturnType<PluginAppApi['getVault']>,
  };
  return app;
}

function memoryApi(options?: Parameters<typeof memoryApp>[0]) {
  const app = memoryApp(options);
  const host = createMemoryPluginSettingsHost();
  host.registerSchema(PLUGIN_ID, PLUGIN_ID, [
    {
      key: ROOT_SETTING_KEY,
      type: 'string',
      default: DEFAULT_ROOT,
      scope: 'workspace',
    },
  ]);
  return { app, settings: host } as Pick<PluginApi, 'app' | 'settings'> & {
    app: ReturnType<typeof memoryApp>;
  };
}

describe('notes root plugin setting', () => {
  it('reads the root from the plugin setting', async () => {
    const api = memoryApi();
    await api.settings.set(ROOT_SETTING_KEY, 'notes');
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('notes');
  });

  it('migrates the legacy data.json root into the setting and drops it from data.json', async () => {
    const api = memoryApi();
    api.app.store.set(PLUGIN_ID, {
      version: 1,
      bookmarks: ['a.md'],
      root: 'diary',
      lastOpenedPath: null,
    });
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('diary');
    expect(api.settings.get(ROOT_SETTING_KEY)).toBe('diary');
    const data = await loadNotesPluginData(api.app);
    expect(data.root).toBeUndefined();
    expect(data.bookmarks).toEqual(['a.md']);
  });

  it('migrates the legacy global root once and then drops the old key', async () => {
    localStorage.setItem(ROOT_STORAGE_KEY, 'notes');
    const api = memoryApi();
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('notes');
    expect(api.settings.isSet(ROOT_SETTING_KEY)).toBe(true);
    expect(localStorage.getItem(ROOT_STORAGE_KEY)).toBeNull();

    // 用户改回工作区根后不再被旧全局值覆盖
    await api.settings.set(ROOT_SETTING_KEY, '');
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('');
  });

  it('drops the leftover global root key once the setting is already saved', async () => {
    localStorage.setItem(ROOT_STORAGE_KEY, 'notes');
    const api = memoryApi();
    await api.settings.set(ROOT_SETTING_KEY, 'diary');
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('diary');
    expect(localStorage.getItem(ROOT_STORAGE_KEY)).toBeNull();
  });

  it('falls back to the workspace root when nothing was saved', async () => {
    localStorage.removeItem(ROOT_STORAGE_KEY);
    const api = memoryApi();
    await expect(resolveNotesWorkspaceRoot(api)).resolves.toBe('');
    expect(api.settings.isSet(ROOT_SETTING_KEY)).toBe(false);
  });

  it('applies a new root, creates the folder and notifies listeners', async () => {
    const api = memoryApi({ folders: ['inbox'] });
    const seen: string[] = [];
    const unsub = subscribeNotesRoot(root => {
      seen.push(root);
    });
    await expect(applyNotesRoot(api, '/diary/')).resolves.toBe('diary');
    unsub();
    expect(api.app.created).toEqual(['diary']);
    expect(api.settings.get(ROOT_SETTING_KEY)).toBe('diary');
    expect(await loadNotesPluginData(api.app)).toMatchObject({
      lastOpenedPath: null,
    });
    expect(seen).toEqual(['diary']);
  });

  it('refuses to apply a root without an active workspace', async () => {
    const api = memoryApi({ workspace: null });
    await expect(applyNotesRoot(api, 'x')).rejects.toThrow(
      /No active workspace/,
    );
  });
});
