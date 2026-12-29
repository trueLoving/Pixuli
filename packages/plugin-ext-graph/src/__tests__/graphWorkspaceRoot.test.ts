import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  createMemoryPluginSettingsHost,
  type PluginApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { DEFAULT_GRAPH_ROOT, ROOT_SETTING_KEY } from '../graphRoot';
import { graphManifest } from '../manifest';
import {
  applyGraphRoot,
  resolveGraphWorkspaceRoot,
  subscribeGraphRoot,
} from '../graphWorkspaceRoot';

function memoryApp(options?: {
  workspace?: string | null;
  folders?: string[];
}): PluginAppApi & { created: string[] } {
  const created: string[] = [];
  const workspace =
    options && 'workspace' in options ? options.workspace : '/vault';
  return {
    ...createEmptyPluginAppApi('desktop'),
    created,
    getWorkspaceSnapshot: () => ({
      localFolders: options?.folders ?? [],
      selectedFolderPath: null,
      workspaceLocalActive: Boolean(workspace),
      workspaceRootPath: workspace,
    }),
    getVault: () =>
      ({
        listFolders: async () => options?.folders ?? [],
        createFolder: async (dir: string) => {
          created.push(dir);
        },
      }) as ReturnType<PluginAppApi['getVault']>,
  };
}

function memoryApi(options?: Parameters<typeof memoryApp>[0]) {
  const app = memoryApp(options);
  const host = createMemoryPluginSettingsHost();
  host.registerSchema(graphManifest.id, graphManifest.id, [
    {
      key: ROOT_SETTING_KEY,
      type: 'string',
      default: DEFAULT_GRAPH_ROOT,
      scope: 'workspace',
    },
  ]);
  return { app, settings: host } as Pick<PluginApi, 'app' | 'settings'> & {
    app: ReturnType<typeof memoryApp>;
  };
}

describe('graph root plugin setting', () => {
  it('reads the root from the plugin setting', async () => {
    const api = memoryApi();
    await api.settings.set(ROOT_SETTING_KEY, 'english');
    await expect(resolveGraphWorkspaceRoot(api)).resolves.toBe('english');
  });

  it('falls back to graph when nothing was saved', async () => {
    const api = memoryApi();
    await expect(resolveGraphWorkspaceRoot(api)).resolves.toBe(
      DEFAULT_GRAPH_ROOT,
    );
    expect(api.settings.isSet(ROOT_SETTING_KEY)).toBe(false);
  });

  it('applies a new root, creates the folder and notifies listeners', async () => {
    const api = memoryApi({ folders: ['inbox'] });
    const seen: string[] = [];
    const unsub = subscribeGraphRoot(root => {
      seen.push(root);
    });
    await expect(applyGraphRoot(api, '/english/')).resolves.toBe('english');
    unsub();
    expect(api.app.created).toEqual(['english']);
    expect(api.settings.get(ROOT_SETTING_KEY)).toBe('english');
    expect(seen).toEqual(['english']);
  });

  it('refuses to apply a root without an active workspace', async () => {
    const api = memoryApi({ workspace: null });
    await expect(applyGraphRoot(api, 'english')).rejects.toThrow(
      /No active workspace/,
    );
  });
});
