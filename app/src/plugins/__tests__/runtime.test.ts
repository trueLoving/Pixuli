import { beforeEach, describe, expect, it } from 'vitest';
import {
  FILES_PLUGIN_ID,
  kindRegistry,
  pluginRuntime,
  startPluginRuntime,
  storageRegistry,
} from '../runtime';
import { PLUGIN_RUNTIME_STATE_KEY } from '../localStorageStateStore';
import { uiRegistry } from '../uiRegistry';

describe('app plugin runtime', () => {
  beforeEach(() => {
    localStorage.removeItem(PLUGIN_RUNTIME_STATE_KEY);
  });

  it('boots core plugins; official optional ones stay off until enabled', async () => {
    startPluginRuntime();
    expect(storageRegistry.getManifest('github')?.id).toBe('github');
    expect(storageRegistry.getManifest('gitee')).toBeUndefined();
    expect(kindRegistry.getManifest('kind.pdf')?.id).toBe('kind.pdf');
    expect(kindRegistry.getManifest('kind.markdown')?.id).toBe('kind.markdown');
    expect(kindRegistry.getManifest('kind.text')?.id).toBe('kind.text');
    expect(kindRegistry.getManifest('kind.video')?.id).toBe('kind.video');
    expect(kindRegistry.getManifest('kind.image')?.id).toBe('kind.image');
    expect(pluginRuntime.getLoadedIds().sort()).toEqual([
      FILES_PLUGIN_ID,
      'feature.operation-log',
      'github',
    ]);
    expect(
      pluginRuntime.listStates().find(s => s.id === 'gitee')?.enabled,
    ).toBe(false);
    expect(
      pluginRuntime.listStates().find(s => s.id === 'feature.lan-share')
        ?.enabled,
    ).toBe(false);
    expect(
      pluginRuntime.listStates().find(s => s.id === 'feature.image-host')
        ?.enabled,
    ).toBe(false);
    expect(
      uiRegistry
        .listActivityViews()
        .some(view => view.id === 'feature.image-host'),
    ).toBe(false);
    expect(
      uiRegistry
        .listActivityViews()
        .some(view => view.id === 'feature.operation-log'),
    ).toBe(true);
    expect(
      uiRegistry.resolveSettingsSection('feature.operation-log'),
    ).toBeUndefined();
    expect(uiRegistry.resolveConnectionFields('github')?.pluginId).toBe(
      'github',
    );
    expect(uiRegistry.resolveConnectionFields('gitee')).toBeUndefined();

    // 直接 setEnabled 仍可装载（设置 UI 走工作区协调器）
    await pluginRuntime.setEnabled('gitee', true);
    expect(storageRegistry.getManifest('gitee')?.id).toBe('gitee');
    expect(uiRegistry.resolveConnectionFields('gitee')?.pluginId).toBe('gitee');

    await pluginRuntime.setEnabled('feature.image-host', true);
    expect(
      uiRegistry
        .listActivityViews()
        .some(view => view.id === 'feature.image-host'),
    ).toBe(true);
    await pluginRuntime.setEnabled('feature.image-host', false);
    expect(
      uiRegistry
        .listActivityViews()
        .some(view => view.id === 'feature.image-host'),
    ).toBe(false);
  });

  it('core plugins cannot be disabled', async () => {
    startPluginRuntime();
    for (const id of [FILES_PLUGIN_ID, 'github', 'feature.operation-log']) {
      await expect(pluginRuntime.setEnabled(id, false)).rejects.toThrow(
        /Cannot disable core plugin/,
      );
    }
    expect(
      uiRegistry.resolvePreview({
        name: 'a.pdf',
        mimeType: 'application/pdf',
        kind: 'pdf',
      })?.id,
    ).toBe('kind.pdf');
  });

  it('setEnabled(false) on an optional plugin unregisters capability and UI', async () => {
    startPluginRuntime();
    await pluginRuntime.setEnabled('gitee', true);
    await pluginRuntime.setEnabled('gitee', false);
    expect(storageRegistry.getManifest('gitee')).toBeUndefined();
    expect(uiRegistry.resolveConnectionFields('gitee')).toBeUndefined();
  });
});
