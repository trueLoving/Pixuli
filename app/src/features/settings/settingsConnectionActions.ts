import { getRepoConfigFromSource } from '@pixuli/core/sources';
import { getSourceSelectionPort } from '@/features/library/sourceSelectionPort';
import { useSourceStore } from '@/features/settings/sourceStore';
import { syncRepoConfigToAssetStore } from '@/features/settings/syncSourceRepoToAssetStore';
import { isStoragePluginRegistered } from '@/storage/registry';
import { useUIStore, type EditingSourceRepoConfig } from '@/stores/uiStore';
import type { ConnectionPurpose } from '@/stores/uiTypes';

/**
 * 编辑已有连接：打开设置 · 同步分区内的统一向导，并快照 config。
 * 编排放在 settings，避免 uiStore 反向依赖 features。
 */
export function openConfigModalForEdit(sourceId: string): boolean {
  const source = useSourceStore.getState().getSourceById(sourceId);
  if (!source || !isStoragePluginRegistered(source.pluginId)) {
    return false;
  }
  const repoConfig = getRepoConfigFromSource(source);
  if (repoConfig) {
    syncRepoConfigToAssetStore(source.pluginId, repoConfig);
  }
  useUIStore.setState({
    showSettingsModal: true,
    showSyncDirectionModal: false,
    showWorkspaceModal: false,
    showKeyboardHelp: false,
    settingsSection: 'sync',
    currentView: 'settings',
    activeMenu: 'settings',
    editingSourceId: sourceId,
    editingSourcePluginId: source.pluginId,
    editingSourceRepoConfig: repoConfig as EditingSourceRepoConfig | null,
    settingsSyncAddOpen: false,
    settingsSyncPrefillPluginId: null,
  });
  return true;
}

/** 向导保存前写入 plugin 与用途，不打开分云大表单 */
export function prepareNewSource(
  pluginId: string,
  purpose?: ConnectionPurpose,
): void {
  getSourceSelectionPort().setStorageType(pluginId);
  useUIStore.setState({
    editingSourceId: null,
    editingSourcePluginId: null,
    editingSourceRepoConfig: null,
    pendingConnectionPurpose: purpose ?? 'defaultSync',
  });
}
