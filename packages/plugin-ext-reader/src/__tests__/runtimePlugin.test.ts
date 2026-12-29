import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  createEmptyPluginAppApi,
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { createRuntimePlugin } from '../runtimePlugin';

describe('createRuntimePlugin', () => {
  it('registers as external desktop/mobile feature and contributes activity view', async () => {
    const ui = createEmptyPluginUiHost();
    const registerActivityView = vi.fn();
    const registerLocales = vi.fn();
    const unregisterActivityView = vi.fn(() => true);
    const unregisterLocales = vi.fn(() => true);
    Object.assign(ui, {
      registerActivityView,
      registerLocales,
      unregisterActivityView,
      unregisterLocales,
    });

    const plugin = createRuntimePlugin();
    expect(plugin.manifest.id).toBe('ext.reader');
    expect(plugin.manifest.origin).toBe('external');
    expect(plugin.manifest.platforms).toEqual(['desktop', 'mobile']);
    expect(plugin.manifest.capabilities).toContain('feature');

    await plugin.onload({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui,
      events: createPluginEventBus(),
      host: createPluginHostApi(),
      app: createEmptyPluginAppApi('desktop'),
      settings: {
        ready: async () => {},
        get: () => undefined as never,
        isSet: () => false,
        set: async () => {},
        subscribe: () => () => {},
      },
    });

    expect(registerActivityView).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'ext.reader',
        pluginId: 'ext.reader',
      }),
    );
    const contribution = registerActivityView.mock.calls[0]?.[0] as {
      icon?: unknown;
    };
    const { container } = render(contribution.icon as never);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(registerLocales).toHaveBeenCalled();

    await plugin.onunload?.();
    expect(unregisterActivityView).toHaveBeenCalledWith('ext.reader');
    expect(unregisterLocales).toHaveBeenCalledWith('ext.reader');
  });
});
