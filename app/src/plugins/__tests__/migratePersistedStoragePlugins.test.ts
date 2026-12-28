import { beforeEach, describe, expect, it } from 'vitest';
import {
  createEmptyPluginUiHost,
  createPluginRuntime,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { enablePersistedStoragePlugins } from '../migratePersistedStoragePlugins';

describe('enablePersistedStoragePlugins', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('seeds enabled when a source references the plugin', async () => {
    const { useSourceStore } = await import('@/features/settings/sourceStore');
    useSourceStore.setState({
      sources: [
        {
          id: 's1',
          label: 'o/r',
          pluginId: 'gitee',
          config: {},
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });

    const runtime = createPluginRuntime({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui: createEmptyPluginUiHost(),
    });
    runtime.registerBuiltin(() => ({
      manifest: {
        id: 'gitee',
        name: 'Gitee',
        version: '1',
        origin: 'builtin',
        capabilities: ['storage'],
        tier: 'optional',
        defaultEnabled: false,
      },
      onload() {},
    }));

    expect(runtime.listStates().find(s => s.id === 'gitee')?.enabled).toBe(
      false,
    );
    enablePersistedStoragePlugins(runtime);
    expect(runtime.listStates().find(s => s.id === 'gitee')?.enabled).toBe(
      true,
    );
  });
});
