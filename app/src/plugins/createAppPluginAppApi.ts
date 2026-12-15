import { Capacitor } from '@capacitor/core';
import type {
  PluginAppApi,
  PluginWorkspaceSnapshot,
} from '@pixuli/core/plugin-runtime';
import {
  readWorkspacePluginData,
  writeWorkspacePluginData,
  type WorkspaceAdapter,
} from '@pixuli/core/vault';
import { useAssetStore } from '@/features/library/assetStore';
import { importDirForSelectedFolder } from '@/features/workspace/workspaceLocalFs';
import {
  getWorkspaceSyncEngine,
  getWorkspaceVault,
} from '@/features/workspace/workspaceRuntime';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { downloadAssetOnPlatform } from '@/platforms/openAsset';
import { getPlatform } from '@/platforms/platform';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useUIStore } from '@/stores/uiStore';
import { showError, showSuccess } from '@/ui/feedback/toast';
import { workspacePluginKey } from './bindWorkspacePlugins';

function activeWorkspaceAdapter(): WorkspaceAdapter | null {
  return workspacePluginKey(useWorkspaceStore.getState())
    ? getWorkspaceVault().adapter
    : null;
}

async function loadPluginData(pluginId: string): Promise<unknown | null> {
  const adapter = activeWorkspaceAdapter();
  return adapter ? readWorkspacePluginData(adapter, pluginId) : null;
}

async function savePluginData(pluginId: string, data: unknown): Promise<void> {
  const adapter = activeWorkspaceAdapter();
  if (!adapter) {
    throw new Error('No active workspace');
  }
  await writeWorkspacePluginData(adapter, pluginId, data);
}

/**
 * useSyncExternalStore 要求 snapshot 在未变时保持引用相等。
 * 每次 new 对象会触发 Maximum update depth。
 */
function createWorkspaceSnapshotCache() {
  let cached: PluginWorkspaceSnapshot = {
    localFolders: [],
    selectedFolderPath: null,
    workspaceLocalActive: false,
    workspaceRootPath: null,
  };

  return (): PluginWorkspaceSnapshot => {
    const workspace = useWorkspaceStore.getState();
    const ui = useUIStore.getState();
    const localFolders = workspace.localFolders;
    const selectedFolderPath = ui.selectedFolderPath;
    const workspaceLocalActive =
      isWorkspaceAvailable() && workspace.mode === 'local';
    const workspaceRootPath = workspacePluginKey(workspace);

    if (
      cached.localFolders === localFolders &&
      cached.selectedFolderPath === selectedFolderPath &&
      cached.workspaceLocalActive === workspaceLocalActive &&
      cached.workspaceRootPath === workspaceRootPath
    ) {
      return cached;
    }

    cached = {
      localFolders,
      selectedFolderPath,
      workspaceLocalActive,
      workspaceRootPath,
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
    loadPluginData,
    savePluginData,
    downloadTextFile: async ({ name, content, mimeType }) => {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      try {
        const platform = getPlatform();
        await downloadAssetOnPlatform(platform, { name, url });
        if (platform !== 'mobile') return 'browser';
        return Capacitor.getPlatform() === 'ios' ? 'documents' : 'downloads';
      } finally {
        URL.revokeObjectURL(url);
      }
    },
  };
}
