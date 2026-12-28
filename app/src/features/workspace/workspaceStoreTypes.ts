import type { AssetItem, AssetUploadData } from '@pixuli/core/types';
import type {
  SyncCheckpointMeta,
  SyncPreview,
  SyncProgressEvent,
  SyncPullMode,
  SyncStatusSummary,
  WorkspaceMode,
} from '@pixuli/core/vault';
import type { LibraryListScope } from '@/features/library/libraryListScope';
import type { WorkspaceReconnectHint } from '@/features/workspace/fsaReconnect';
import type { FolderPullState } from '@/features/workspace/folderSyncUi';
import type { SyncRunOutcome } from '@/features/workspace/syncOutcome';

export type SyncPanelStep = 'choose' | 'preview' | 'running' | 'result';

export interface SyncPanelState {
  step: SyncPanelStep;
  direction: 'push' | 'pull' | null;
  preview: SyncPreview | null;
  previewLoading: boolean;
  previewError: string | null;
  outcome: SyncRunOutcome | null;
  /** pull 预览所选范围；缺省按 lazy */
  pullMode?: SyncPullMode;
}

export interface WorkspaceState {
  mode: WorkspaceMode;
  rootPath: string | null;
  displayName: string | null;
  rootDisplayPath: string | null;
  /** 当前范围下的资源（可无预览 blob；见 deferPreview） */
  localAssets: AssetItem[];
  /** 当前范围匹配总数（根视图 / 全库搜索可能大于 localAssets.length） */
  scopedTotal: number;
  /** 全库 relativePath，仅供文件夹树计数（无 blob） */
  indexPaths: string[];
  localFolders: string[];
  loading: boolean;
  pushing: boolean;
  syncing: boolean;
  syncStatus: SyncStatusSummary | null;
  /**
   * 仍待进夹懒拉取的文件夹键（与引擎 stamp dirty 对齐）。
   * UI 文案用「待更新」，不暴露 dirty。
   */
  dirtyFolders: string[];
  /** 当前（或最近）进夹懒拉取状态 */
  folderPull: FolderPullState | null;
  /** 同步过程进度（关闭面板后仍可回看） */
  syncProgress: SyncProgressEvent | null;
  /** 同步面板会话（预览 / 进行 / 结果） */
  syncPanel: SyncPanelState | null;
  error: string | null;
  syncMessage: string | null;
  syncOutcome: SyncRunOutcome | null;
  /** Web FSA：刷新后需用户手势重新授权 / 重选文件夹 */
  reconnect: WorkspaceReconnectHint | null;
  isLocalActive: () => boolean;
  needsWorkspaceSetup: () => boolean;
  initialize: () => Promise<void>;
  pickWorkspace: (options?: {
    pullAfter?: boolean;
    backend?: 'opfs' | 'fsa' | 'saf';
  }) => Promise<boolean>;
  /** 用户点击后恢复已保存的本机文件夹工作区（Web FSA / Mobile SAF） */
  reconnectWorkspace: () => Promise<boolean>;
  clearWorkspace: () => Promise<void>;
  resumeLocalWorkspace: () => Promise<boolean>;
  syncBindingsFromSources: () => Promise<void>;
  refreshLocalAssets: (options?: LibraryListScope) => Promise<void>;
  refreshRootDisplayPath: () => Promise<void>;
  refreshSyncStatus: () => Promise<void>;
  scanWorkspace: () => Promise<void>;
  importLocalAsset: (uploadData: AssetUploadData) => Promise<AssetItem | null>;
  updateLocalMetadata: (
    relativePath: string,
    patch: { name?: string; tags?: string[]; description?: string },
  ) => Promise<void>;
  pushPendingToRemote: () => Promise<SyncRunOutcome>;
  pullFromRemote: () => Promise<SyncRunOutcome>;
  runSync: (direction?: 'push' | 'pull' | 'both') => Promise<SyncRunOutcome>;
  /** 打开同步 Activity：若正在同步或有结果则恢复会话，否则进入选方向 */
  openSyncPanel: () => void;
  /** 离开同步视图；同步进行中保留会话供再打开 */
  closeSyncPanel: () => void;
  /** 选方向后加载预览清单 */
  loadSyncPreview: (direction: 'push' | 'pull') => Promise<void>;
  /** pull 预览：懒拉当前层 / 立即更新全部脏夹 */
  setSyncPullMode: (mode: SyncPullMode) => void;
  /** 从预览返回选方向 */
  backToSyncChoose: () => void;
  /** 结果页完成：回到选方向 */
  dismissSyncResult: () => void;
  /** Esc / 系统返回在同步视图内的回退 */
  handleSyncViewBack: () => void;
  /** 最近一次同步检查点元数据 */
  getLatestCheckpointMeta: () => Promise<SyncCheckpointMeta | null>;
  /** 恢复到最近一次同步检查点 */
  restoreCheckpoint: () => Promise<SyncRunOutcome>;
  /** 删除本地检查点 */
  clearCheckpoint: () => Promise<void>;
  /** 进夹时若 stamp 脏则浅拉该层 */
  pullDirtyFolderIfNeeded: (
    folderPath: string | null | undefined,
  ) => Promise<void>;
  /** 进夹懒拉失败后重试当前层 */
  retryFolderPull: (folderPath: string | null | undefined) => Promise<void>;
  softDeleteLocal: (relativePath: string) => Promise<void>;
  refreshLocalFolders: () => Promise<void>;
  createLocalFolder: (relativeDir: string) => Promise<void>;
  renameLocalFolder: (fromDir: string, toDir: string) => Promise<void>;
  deleteLocalFolder: (relativeDir: string) => Promise<number>;
  moveLocalFile: (relativePath: string, targetDir: string) => Promise<void>;
  moveLocalFiles: (
    relativePaths: string[],
    targetDir: string,
  ) => Promise<number>;
  clearError: () => void;
}

export type WorkspaceStoreGet = () => WorkspaceState;
export type WorkspaceStoreSet = (
  partial:
    | Partial<WorkspaceState>
    | ((state: WorkspaceState) => Partial<WorkspaceState>),
) => void;
