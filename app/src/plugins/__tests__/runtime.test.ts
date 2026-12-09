import { beforeEach, describe, expect, it } from 'vitest';
import {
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

  it('boots github and kinds by default; gitee stays off until enabled', async () => {
    startPluginRuntime();
    expect(storageRegistry.getManifest('github')?.id).toBe('github');
    expect(storageRegistry.getManifest('gitee')).toBeUndefined();
    expect(kindRegistry.getManifest('kind.pdf')?.id).toBe('kind.pdf');
    expect(kindRegistry.getManifest('kind.markdown')?.id).toBe('kind.markdown');
    expect(kindRegistry.getManifest('kind.text')?.id).toBe('kind.text');
    expect(kindRegistry.getManifest('kind.video')?.id).toBe('kind.video');
    expect(kindRegistry.getManifest('kind.image')?.id).toBe('kind.image');
    expect(pluginRuntime.getLoadedIds().sort()).toEqual([
      'feature.lan-share',
      'feature.operation-log',
      'github',
      'kind.image',
      'kind.markdown',
      'kind.pdf',
      'kind.text',
      'kind.video',
    ]);
    expect(
      pluginRuntime.listStates().find(s => s.id === 'gitee')?.enabled,
    ).toBe(false);
    expect(
      uiRegistry.resolveSettingsSection('feature.lan-share')?.pluginId,
    ).toBe('feature.lan-share');
    expect(
      uiRegistry.resolveSettingsSection('feature.operation-log')?.pluginId,
    ).toBe('feature.operation-log');
    expect(uiRegistry.resolveConnectionFields('github')?.pluginId).toBe(
      'github',
    );
    expect(uiRegistry.resolveConnectionFields('gitee')).toBeUndefined();

    await pluginRuntime.setEnabled('gitee', true);
    expect(storageRegistry.getManifest('gitee')?.id).toBe('gitee');
    expect(uiRegistry.resolveConnectionFields('gitee')?.pluginId).toBe('gitee');
  });

  it('setEnabled(false) unregisters capability and UI together', async () => {
    startPluginRuntime();
    await pluginRuntime.setEnabled('kind.pdf', false);
    expect(kindRegistry.getManifest('kind.pdf')).toBeUndefined();
    expect(
      pluginRuntime.listStates().find(s => s.id === 'kind.pdf')?.enabled,
    ).toBe(false);
    expect(
      uiRegistry.resolvePreview({
        name: 'a.pdf',
        mimeType: 'application/pdf',
        kind: 'pdf',
      })?.id,
    ).toBeUndefined();

    await pluginRuntime.setEnabled('kind.pdf', true);
    expect(kindRegistry.getManifest('kind.pdf')?.id).toBe('kind.pdf');
    expect(
      uiRegistry.resolvePreview({
        name: 'a.pdf',
        mimeType: 'application/pdf',
        kind: 'pdf',
      })?.id,
    ).toBe('kind.pdf');
  });
});
