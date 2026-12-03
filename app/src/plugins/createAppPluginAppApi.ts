import type {
  PluginAppApi,
  PluginWorkspaceSnapshot,
} from '@pixuli/core/plugin-runtime';
import { useAssetStore } from '@/features/library/assetStore';
import { importDirForSelectedFolder } from '@/features/workspace/workspaceLocalFs';
import {
  getWorkspaceSyncEngine,
  getWorkspaceVault,
} from '@/features/workspace/workspaceRuntime';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { getPlatform } from '@/platforms/platform';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useUIStore } from '@/stores/uiStore';
import { showError, showSuccess } from '@/ui/feedback/toast';

/**
 * useSyncExternalStore 要求 snapshot 在未变时保持引用相等。
 * 每次 new 对象会触发 Maximum update depth。
 */
function createWorkspaceSnapshotCache() {
  let cached: PluginWorkspaceSnapshot = {
    localFolders: [],
    selectedFolderPath: null,
    workspaceLocalActive: false,
  };

  return (): PluginWorkspaceSnapshot => {
    const workspace = useWorkspaceStore.getState();
    const ui = useUIStore.getState();
    const localFolders = workspace.localFolders;
    const selectedFolderPath = ui.selectedFolderPath;
    const workspaceLocalActive =
      isWorkspaceAvailable() && workspace.mode === 'local';

    if (
      cached.localFolders === localFolders &&
      cached.selectedFolderPath === selectedFolderPath &&
      cached.workspaceLocalActive === workspaceLocalActive
    ) {
      return cached;
    }

    cached = {
      localFolders,
      selectedFolderPath,
      workspaceLocalActive,
    };
    return cached;
  };
}

/** 通用 PluginApi.app 实现（不绑定具体 Feature 插件） */
export function createAppPluginAppApi(): PluginAppApi {
  const getWorkspaceSnapshot = createWorkspaceSnapshotCache();

  return {
    getPlatform,
    showError,
    showSuccess,
    closeSettingsModal: () => useUIStore.getState().closeSettingsModal(),
    getWorkspaceSnapshot,
    subscribeWorkspace: listener => {
      // 仅相关字段变化时通知，避免无关 store 更新打爆订阅方
      let prev = getWorkspaceSnapshot();
      const notifyIfChanged = () => {
        const next = getWorkspaceSnapshot();
        if (next !== prev) {
          prev = next;
          listener();
        }
      };
      const unsubWorkspace = useWorkspaceStore.subscribe(notifyIfChanged);
      const unsubUi = useUIStore.subscribe(notifyIfChanged);
      return () => {
        unsubWorkspace();
        unsubUi();
      };
    },
    loadAssets: () => useAssetStore.getState().loadAssets(),
    importDirForSelectedFolder,
    getVault: () => getWorkspaceVault(),
    getSyncEngine: () => getWorkspaceSyncEngine(),
  };
}
