import { describe, expect, it, vi } from 'vitest';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import {
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
} from '@pixuli/core/plugin-runtime';
import { createMarkdownRuntimePlugin } from '../runtimePlugin';
import { markdownKindManifest } from '../manifest';

describe('createMarkdownRuntimePlugin', () => {
  it('registers and unregisters capability and UI via lifecycle', async () => {
    const storage = createStoragePluginRegistry();
    const kinds = createKindPluginRegistry();
    const ui = createEmptyPluginUiHost();
    const registerPreview = vi.spyOn(ui, 'registerPreview');
    const registerKindAction = vi.spyOn(ui, 'registerKindAction');
    const unregisterPreview = vi.spyOn(ui, 'unregisterPreview');
    const unregisterKindAction = vi.spyOn(ui, 'unregisterKindAction');
    const plugin = createMarkdownRuntimePlugin();

    await plugin.onload({
      storage,
      kinds,
      ui,
      events: createPluginEventBus(),
      host: createPluginHostApi(),
    });
    expect(kinds.getManifest(markdownKindManifest.id)?.id).toBe(
      'kind.markdown',
    );
    expect(kinds.getManifest(markdownKindManifest.id)?.capabilities.edit).toBe(
      true,
    );
    expect(registerPreview).toHaveBeenCalled();
    expect(registerKindAction).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'kind.markdown.edit',
        panel: 'editor',
      }),
    );

    await plugin.onunload?.();
    expect(kinds.getManifest(markdownKindManifest.id)).toBeUndefined();
    expect(unregisterPreview).toHaveBeenCalledWith('kind.markdown');
    expect(unregisterKindAction).toHaveBeenCalledWith('kind.markdown.edit');
  });
});
