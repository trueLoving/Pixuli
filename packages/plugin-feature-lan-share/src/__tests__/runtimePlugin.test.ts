import { describe, expect, it, vi } from 'vitest';
import {
  createEmptyPluginAppApi,
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { createLanShareRuntimePlugin } from '../runtimePlugin';

describe('createLanShareRuntimePlugin', () => {
  it('registers feature settings + host service on load', async () => {
    const ui = createEmptyPluginUiHost();
    const registerSettingsSection = vi.fn();
    const registerCommand = vi.fn();
    const registerOverlay = vi.fn();
    const unregisterSettingsSection = vi.fn(() => true);
    const unregisterCommand = vi.fn(() => true);
    const unregisterOverlay = vi.fn(() => true);
    Object.assign(ui, {
      registerSettingsSection,
      registerCommand,
      registerOverlay,
      unregisterSettingsSection,
      unregisterCommand,
      unregisterOverlay,
    });

    const host = createPluginHostApi();
    const plugin = createLanShareRuntimePlugin();
    expect(plugin.manifest.id).toBe('feature.lan-share');
    expect(plugin.manifest.capabilities).toContain('feature');
    expect(plugin.manifest.platforms).toEqual(['desktop', 'mobile']);

    await plugin.onload({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui,
      events: createPluginEventBus(),
      host,
      app: createEmptyPluginAppApi('desktop'),
    });

    expect(registerSettingsSection).toHaveBeenCalled();
    expect(registerCommand).toHaveBeenCalled();
    expect(registerOverlay).toHaveBeenCalled();
    expect(host.listServiceIds()).toContain('lan-share');

    await plugin.onunload?.();
    expect(host.listServiceIds()).not.toContain('lan-share');
    expect(unregisterSettingsSection).toHaveBeenCalled();
    expect(unregisterCommand).toHaveBeenCalled();
    expect(unregisterOverlay).toHaveBeenCalled();
  });
});
