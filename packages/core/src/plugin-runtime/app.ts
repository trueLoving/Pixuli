import type { LocalVault, SyncEngine } from '../vault';

export type PluginPlatform = 'web' | 'desktop' | 'mobile';

/** 工作区浅快照（Feature UI 订阅用） */
export interface PluginWorkspaceSnapshot {
  localFolders: string[];
  selectedFolderPath: string | null;
  workspaceLocalActive: boolean;
}

/**
 * App 注入的通用壳能力（非插件专用 bridge）。
 * Feature / Kind 经 PluginApi.app 使用，避免 App 按 pluginId 特判。
 */
export interface PluginAppApi {
  getPlatform(): PluginPlatform;
  showError(message: string): void;
  showSuccess(message: string): void;
  closeSettingsModal(): void;
  getWorkspaceSnapshot(): PluginWorkspaceSnapshot;
  subscribeWorkspace(listener: () => void): () => void;
  loadAssets(): Promise<void>;
  importDirForSelectedFolder(folder: string): string;
  getVault(): LocalVault;
  getSyncEngine(): SyncEngine;
}

const EMPTY_SNAPSHOT: PluginWorkspaceSnapshot = {
  localFolders: [],
  selectedFolderPath: null,
  workspaceLocalActive: false,
};

/** 测试与无壳环境 */
export function createEmptyPluginAppApi(
  platform: PluginPlatform = 'web',
): PluginAppApi {
  return {
    getPlatform: () => platform,
    showError() {},
    showSuccess() {},
    closeSettingsModal() {},
    getWorkspaceSnapshot: () => EMPTY_SNAPSHOT,
    subscribeWorkspace: () => () => {},
    async loadAssets() {},
    importDirForSelectedFolder: () => '',
    getVault: () => {
      throw new Error('PluginAppApi.getVault is not available');
    },
    getSyncEngine: () => {
      throw new Error('PluginAppApi.getSyncEngine is not available');
    },
  };
}

/** 未声明 platforms 或空数组 → 全平台可用 */
export function isManifestAvailableOnPlatform(
  manifest: { platforms?: readonly PluginPlatform[] },
  platform: PluginPlatform | undefined,
): boolean {
  const platforms = manifest.platforms;
  if (!platforms || platforms.length === 0) return true;
  if (!platform) return true;
  return platforms.includes(platform);
}
