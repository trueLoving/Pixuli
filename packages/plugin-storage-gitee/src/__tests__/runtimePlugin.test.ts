import { describe, expect, it, vi } from 'vitest';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import {
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
  createPluginRuntime,
} from '@pixuli/core/plugin-runtime';
import { createGiteeRuntimePlugin } from '../runtimePlugin';
import { giteeManifest } from '../manifest';

function pluginApi(
  storage = createStoragePluginRegistry(),
  ui = createEmptyPluginUiHost(),
) {
  return {
    storage,
    kinds: createKindPluginRegistry(),
    ui,
    events: createPluginEventBus(),
    host: createPluginHostApi(),
  };
}

describe('createGiteeRuntimePlugin', () => {
  it('registers and unregisters capability and UI via lifecycle', async () => {
    const storage = createStoragePluginRegistry();
    const ui = createEmptyPluginUiHost();
    const registerFields = vi.spyOn(ui, 'registerConnectionFields');
    const unregisterFields = vi.spyOn(ui, 'unregisterConnectionFields');
    const plugin = createGiteeRuntimePlugin();

    await plugin.onload(pluginApi(storage, ui));
    expect(storage.getManifest(giteeManifest.id)?.id).toBe('gitee');
    expect(registerFields).toHaveBeenCalled();

    await plugin.onunload?.();
    expect(storage.getManifest(giteeManifest.id)).toBeUndefined();
    expect(unregisterFields).toHaveBeenCalledWith('gitee');
  });

  it('defaults to disabled when registered via runtime', async () => {
    const runtime = createPluginRuntime({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui: createEmptyPluginUiHost(),
    });
    runtime.registerBuiltin(createGiteeRuntimePlugin);
    expect(runtime.listStates().find(s => s.id === 'gitee')?.enabled).toBe(
      false,
    );
    const results = await runtime.start();
    expect(results.find(r => r.id === 'gitee')).toEqual({
      id: 'gitee',
      ok: true,
    });
    expect(runtime.getLoadedIds()).not.toContain('gitee');
  });
});
