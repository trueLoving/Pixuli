import { describe, expect, it, vi } from 'vitest';
import {
  createEmptyPluginAppApi,
  createEmptyPluginUiHost,
  createMemoryPluginSettingsHost,
  createPluginEventBus,
  createPluginHostApi,
  scopePluginSettingsApi,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { createImageHostRuntimePlugin } from '../runtimePlugin';

describe('createImageHostRuntimePlugin', () => {
  it('registers as optional activity view and stays off by default', async () => {
    const ui = createEmptyPluginUiHost();
    const registerActivityView = vi.fn();
    const registerSettingsSection = vi.fn();
    const registerLocales = vi.fn();
    const unregisterActivityView = vi.fn(() => true);
    const unregisterLocales = vi.fn(() => false);
    Object.assign(ui, {
      registerActivityView,
      registerSettingsSection,
      registerLocales,
      unregisterActivityView,
      unregisterLocales,
    });

    const plugin = createImageHostRuntimePlugin();
    expect(plugin.manifest.id).toBe('feature.image-host');
    expect(plugin.manifest.capabilities).toContain('feature');
    expect(plugin.manifest.tier).toBe('optional');
    expect(plugin.manifest.defaultEnabled).toBe(false);
    expect(plugin.manifest.platforms).toBeUndefined();

    await plugin.onload({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui,
      events: createPluginEventBus(),
      host: createPluginHostApi(),
      app: createEmptyPluginAppApi('web'),
      settings: scopePluginSettingsApi(
        createMemoryPluginSettingsHost(),
        'feature.image-host',
      ),
    });

    expect(registerActivityView).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'feature.image-host',
        pluginId: 'feature.image-host',
      }),
    );
    expect(registerSettingsSection).not.toHaveBeenCalled();
    expect(registerLocales).toHaveBeenCalled();

    await plugin.onunload?.();
    expect(unregisterActivityView).toHaveBeenCalledWith('feature.image-host');
    expect(unregisterLocales).toHaveBeenCalled();
  });
});
