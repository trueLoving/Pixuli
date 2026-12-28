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
  it('registers activity view, settings section + host service on load', async () => {
    const ui = createEmptyPluginUiHost();
    const registerActivityView = vi.fn();
    const registerSettingsSection = vi.fn();
    const registerCommand = vi.fn();
    const registerOverlay = vi.fn();
    const unregisterSettingsSection = vi.fn(() => true);
    const unregisterActivityView = vi.fn(() => true);
    const unregisterCommand = vi.fn(() => true);
    const unregisterOverlay = vi.fn(() => true);
    Object.assign(ui, {
      registerActivityView,
      registerSettingsSection,
      registerCommand,
      registerOverlay,
      unregisterSettingsSection,
      unregisterActivityView,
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

    expect(registerActivityView).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'feature.lan-share',
        pluginId: 'feature.lan-share',
      }),
    );
    expect(registerSettingsSection).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'feature.lan-share.settings',
        pluginId: 'feature.lan-share',
        platforms: ['desktop', 'mobile'],
      }),
    );
    expect(registerCommand).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'feature.lan-share.import',
        placements: ['commandPalette'],
      }),
    );
    expect(registerOverlay).toHaveBeenCalled();
    expect(host.listServiceIds()).toContain('lan-share');

    await plugin.onunload?.();
    expect(host.listServiceIds()).not.toContain('lan-share');
    expect(unregisterSettingsSection).toHaveBeenCalledWith(
      'feature.lan-share.settings',
    );
    expect(unregisterActivityView).toHaveBeenCalledWith('feature.lan-share');
    expect(unregisterCommand).toHaveBeenCalled();
    expect(unregisterOverlay).toHaveBeenCalled();
  });
});
