/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { loadNotesPluginData } from '../src/bookmarks';
import { ROOT_STORAGE_KEY } from '../src/helpers';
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
  const workspace = options?.workspace ?? '/vault';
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

describe('notes root settings', () => {
  it('migrates the legacy global root into the current workspace once', async () => {
    localStorage.setItem(ROOT_STORAGE_KEY, 'notes');
    const app = memoryApp();
    await expect(resolveNotesWorkspaceRoot(app)).resolves.toBe('notes');
    expect(await loadNotesPluginData(app)).toMatchObject({ root: 'notes' });
  });

  it('applies a new root, creates the folder and notifies listeners', async () => {
    const app = memoryApp({ folders: ['inbox'] });
    const seen: string[] = [];
    const unsub = subscribeNotesRoot(root => {
      seen.push(root);
    });
    await expect(applyNotesRoot(app, '/diary/')).resolves.toBe('diary');
    unsub();
    expect(app.created).toEqual(['diary']);
    expect(await loadNotesPluginData(app)).toMatchObject({
      root: 'diary',
      lastOpenedPath: null,
    });
    expect(seen).toEqual(['diary']);
  });
});
