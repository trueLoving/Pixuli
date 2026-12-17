import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createEmptyPluginUiHost,
  createPluginRuntime,
  type RuntimePlugin,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import {
  MemoryWorkspaceAdapter,
  readWorkspacePlugins,
  writeWorkspacePlugins,
} from '@pixuli/core/vault';

const mocks = vi.hoisted(() => ({
  runtime: null as unknown as ReturnType<typeof createPluginRuntime>,
  adapter: null as unknown as MemoryWorkspaceAdapter,
  legacy: [] as string[],
}));

vi.mock('../runtime', () => ({
  get pluginRuntime() {
    return mocks.runtime;
  },
  externalPluginsRegistered: Promise.resolve(),
}));

vi.mock('@/features/workspace/workspaceRuntime', () => ({
  getWorkspaceVault: () => ({ adapter: mocks.adapter }),
}));

vi.mock('../legacyExternalPlugins', () => ({
  readLegacyEnabledExternalPlugins: () => mocks.legacy,
}));

import {
  hasActiveWorkspaceForPlugins,
  isThirdPartyEnabledInWorkspace,
  listMissingWorkspacePlugins,
  pauseWorkspacePlugins,
  refreshWorkspacePlugins,
  resetWorkspacePluginsForTest,
  setActiveWorkspaceForPlugins,
  setThirdPartyEnabledInWorkspace,
} from '../workspacePlugins';

function externalPlugin(id: string): () => RuntimePlugin {
  return () => ({
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      origin: 'external',
      capabilities: [],
    },
    onload: () => {},
  });
}

function optionalFeaturePlugin(id: string): () => RuntimePlugin {
  return () => ({
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      origin: 'builtin',
      tier: 'optional',
      capabilities: ['feature'],
      defaultEnabled: false,
    },
    onload: () => {},
  });
}

function optionalStoragePlugin(id: string): () => RuntimePlugin {
  return () => ({
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      origin: 'builtin',
      tier: 'optional',
      capabilities: ['storage'],
      defaultEnabled: false,
    },
    onload: () => {},
  });
}

async function openWorkspace(key: string | null): Promise<void> {
  setActiveWorkspaceForPlugins(key);
  await refreshWorkspacePlugins();
}

describe('workspace plugin coordinator', () => {
  beforeEach(async () => {
    resetWorkspacePluginsForTest();
    mocks.runtime = createPluginRuntime({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui: createEmptyPluginUiHost(),
    });
    mocks.runtime.registerExternal(externalPlugin('ext.a'));
    mocks.runtime.registerExternal(externalPlugin('ext.b'));
    mocks.runtime.registerBuiltin(optionalFeaturePlugin('feature.lan-share'));
    mocks.runtime.registerBuiltin(optionalStoragePlugin('gitee'));
    mocks.adapter = new MemoryWorkspaceAdapter();
    await mocks.adapter.pickRoot();
    mocks.legacy = [];
  });

  it('loads only plugins enabled in the active workspace', async () => {
    await writeWorkspacePlugins(mocks.adapter, ['ext.a']);
    await openWorkspace('/ws1');

    expect(hasActiveWorkspaceForPlugins()).toBe(true);
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.a']);
    expect(isThirdPartyEnabledInWorkspace('ext.b')).toBe(false);
  });

  it('switches loaded set with the workspace and unloads on close', async () => {
    await writeWorkspacePlugins(mocks.adapter, ['ext.a']);
    await openWorkspace('/ws1');

    mocks.adapter = new MemoryWorkspaceAdapter();
    await mocks.adapter.pickRoot();
    await writeWorkspacePlugins(mocks.adapter, ['ext.b']);
    await openWorkspace('/ws2');
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.b']);

    await openWorkspace(null);
    expect(mocks.runtime.getLoadedIds()).toEqual([]);
    expect(hasActiveWorkspaceForPlugins()).toBe(false);
  });

  it('persists toggles to .pixuli/plugins.json', async () => {
    await openWorkspace('/ws1');
    await setThirdPartyEnabledInWorkspace('ext.b', true);

    expect(await readWorkspacePlugins(mocks.adapter)).toEqual(['ext.b']);
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.b']);

    await setThirdPartyEnabledInWorkspace('ext.b', false);
    expect(await readWorkspacePlugins(mocks.adapter)).toEqual([]);
    expect(mocks.runtime.getLoadedIds()).toEqual([]);
  });

  it('rejects toggles without an active workspace', async () => {
    await expect(
      setThirdPartyEnabledInWorkspace('ext.a', true),
    ).rejects.toThrow('No active workspace');
  });

  it('migrates legacy global enable state when plugins.json is missing', async () => {
    mocks.legacy = ['ext.a'];
    await openWorkspace('/ws1');

    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.a']);
    expect(await readWorkspacePlugins(mocks.adapter)).toEqual(['ext.a']);
  });

  it('does not create plugins.json when there is nothing to migrate', async () => {
    await openWorkspace('/ws1');
    expect(await readWorkspacePlugins(mocks.adapter)).toBeNull();
  });

  it('reports workspace-enabled plugins that are not installed', async () => {
    await writeWorkspacePlugins(mocks.adapter, ['ext.a', 'ext.missing']);
    await openWorkspace('/ws1');
    expect(listMissingWorkspacePlugins()).toEqual(['ext.missing']);
  });

  it('keeps enable lists isolated when vault adapter swaps before key updates', async () => {
    const adapterA = new MemoryWorkspaceAdapter();
    await adapterA.pickRoot();
    await writeWorkspacePlugins(adapterA, ['ext.a']);
    mocks.adapter = adapterA;
    await openWorkspace('/ws1');
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.a']);

    // 模拟换库窗口：vault 已指 B，但插件 key 仍是 A
    const adapterB = new MemoryWorkspaceAdapter();
    await adapterB.pickRoot();
    await writeWorkspacePlugins(adapterB, ['ext.b']);
    mocks.adapter = adapterB;

    await setThirdPartyEnabledInWorkspace('ext.a', false);
    expect(await readWorkspacePlugins(adapterA)).toEqual([]);
    expect(await readWorkspacePlugins(adapterB)).toEqual(['ext.b']);

    await openWorkspace('/ws2');
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.b']);
    expect(await readWorkspacePlugins(adapterA)).toEqual([]);
  });

  it('pause unloads third-party before vault reset', async () => {
    await writeWorkspacePlugins(mocks.adapter, ['ext.a']);
    await openWorkspace('/ws1');
    expect(mocks.runtime.getLoadedIds()).toEqual(['ext.a']);

    await pauseWorkspacePlugins();
    expect(mocks.runtime.getLoadedIds()).toEqual([]);
    expect(hasActiveWorkspaceForPlugins()).toBe(false);
  });

  it('scopes official optional plugins per workspace (LAN / Gitee)', async () => {
    await writeWorkspacePlugins(mocks.adapter, ['feature.lan-share', 'gitee']);
    await openWorkspace('/ws1');
    expect(mocks.runtime.getLoadedIds().sort()).toEqual([
      'feature.lan-share',
      'gitee',
    ]);

    const adapterB = new MemoryWorkspaceAdapter();
    await adapterB.pickRoot();
    await writeWorkspacePlugins(adapterB, []);
    mocks.adapter = adapterB;
    await openWorkspace('/ws2');
    expect(mocks.runtime.getLoadedIds()).toEqual([]);
    expect(isThirdPartyEnabledInWorkspace('gitee')).toBe(false);

    await setThirdPartyEnabledInWorkspace('gitee', true);
    expect(await readWorkspacePlugins(adapterB)).toEqual(['gitee']);
    expect(mocks.runtime.getLoadedIds()).toEqual(['gitee']);
  });
});
