import type { LocalVault, SyncEngine } from '../vault';

export type PluginPlatform = 'web' | 'desktop' | 'mobile';

/** 工作区浅快照（Feature UI 订阅用） */
export interface PluginWorkspaceSnapshot {
  localFolders: string[];
  selectedFolderPath: string | null;
  workspaceLocalActive: boolean;
  /** 当前工作区根路径；无工作区为 null。插件据此切换工作区级配置 */
  workspaceRootPath: string | null;
}

/** 壳侧「导出到本机」落点（供 UI 文案） */
export type PluginDownloadDestination = 'browser' | 'downloads' | 'documents';

/** 当前工作区远端连接摘要（复制链接三态） */
export interface PluginRemoteLinkSnapshot {
  connected: boolean;
  privateRepo: boolean;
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
  /**
   * 读本插件在当前工作区的配置（`.pixuli/plugins/<id>/data.json`，永不同步）。
   * 无工作区或无配置时返回 null。
   */
  loadPluginData(pluginId: string): Promise<unknown | null>;
  /** 写本插件在当前工作区的配置；无活动工作区时抛错 */
  savePluginData(pluginId: string, data: unknown): Promise<void>;
  /**
   * 将文本内容保存到本机下载目标（Web/Desktop 浏览器下载；
   * Android「下载」；iOS「文稿」）。
   */
  downloadTextFile(options: {
    name: string;
    content: string;
    mimeType: string;
  }): Promise<PluginDownloadDestination>;
  /** 当前工作区是否已连接远端，以及选中仓库是否私有 */
  getRemoteLinkSnapshot(): PluginRemoteLinkSnapshot;
  /**
   * 已有远端路径的库内文件公网 URL。
   * 未连接、无远端路径或 Provider 无法生成时返回 null。
   */
  resolvePublicUrl(relativePath: string): Promise<string | null>;
  /** 复制文本到剪贴板（含 Mobile Capacitor 回退） */
  copyText(text: string): Promise<void>;
}

const EMPTY_SNAPSHOT: PluginWorkspaceSnapshot = {
  localFolders: [],
  selectedFolderPath: null,
  workspaceLocalActive: false,
  workspaceRootPath: null,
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
    loadPluginData: async () => null,
    savePluginData: async () => {
      throw new Error('PluginAppApi.savePluginData is not available');
    },
    downloadTextFile: async () => 'browser',
    getRemoteLinkSnapshot: () => ({ connected: false, privateRepo: false }),
    resolvePublicUrl: async () => null,
    copyText: async () => {},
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
