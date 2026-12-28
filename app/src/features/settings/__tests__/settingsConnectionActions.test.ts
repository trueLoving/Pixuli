import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useUIStore } from '@/stores/uiStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { useAssetStore } from '@/features/library/assetStore';
import {
  openConfigModalForEdit,
  prepareNewSource,
} from '../settingsConnectionActions';

vi.mock('@/storage/registry', async importOriginal => {
  const actual = await importOriginal<typeof import('@/storage/registry')>();
  return {
    ...actual,
    isStoragePluginRegistered: () => true,
  };
});

const giteeSource = {
  id: 'gt-edit-1',
  label: 'o/media',
  pluginId: 'gitee' as const,
  config: {
    owner: 'sakura0922',
    repo: 'Media',
    branch: 'main',
    token: 'secret-token',
    path: 'images',
  },
  createdAt: 1,
  updatedAt: 1,
};

describe('settingsConnectionActions', () => {
  beforeEach(() => {
    useUIStore.setState({
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
    });
    useSourceStore.setState({
      sources: [giteeSource],
      selectedSourceId: 'gt-edit-1',
    });
    useAssetStore.setState({
      storageType: 'gitee',
      storageConfig: null,
      storageProvider: null,
      assets: [],
      loading: false,
      error: null,
    });
  });

  it('openConfigModalForEdit 打开设置同步向导并快照 config', () => {
    const ok = openConfigModalForEdit('gt-edit-1');
    expect(ok).toBe(true);

    const ui = useUIStore.getState();
    expect(ui.showSettingsModal).toBe(true);
    expect(ui.currentView).toBe('settings');
    expect(ui.settingsSection).toBe('sync');
    expect(ui.editingSourceId).toBe('gt-edit-1');
    expect(ui.editingSourcePluginId).toBe('gitee');
    expect(ui.editingSourceRepoConfig).toMatchObject({
      owner: 'sakura0922',
      repo: 'Media',
      token: 'secret-token',
      path: 'images',
    });

    expect(useAssetStore.getState().storageType).toBe('gitee');
    expect(useAssetStore.getState().storageConfig?.owner).toBe('sakura0922');
  });

  it('prepareNewSource 经 port 写入 storageType 与用途', () => {
    prepareNewSource('github', 'backup');
    expect(useAssetStore.getState().storageType).toBe('github');
    expect(useUIStore.getState().pendingConnectionPurpose).toBe('backup');
    expect(useUIStore.getState().editingSourceId).toBeNull();
  });
});
