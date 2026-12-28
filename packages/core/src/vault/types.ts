import type { StorageProviderConfig } from '../plugins/types';
import type { AssetCaptureMetadata } from '../types/assetCapture';

export type WorkspaceAdapterKind = 'desktop' | 'web' | 'mobile';

/** 读写工作区文件的端口；由各端实现（Desktop FS / Web OPFS / Mobile SAF） */
export interface WorkspaceAdapter {
  readonly kind: WorkspaceAdapterKind;
  isReady(): boolean;
  /** Desktop 绝对路径；Web/Mobile 为虚拟根 id */
  getRootPath(): string | null;
  pickRoot(): Promise<boolean>;
  readFile(relativePath: string): Promise<Uint8Array>;
  writeFile(relativePath: string, data: Uint8Array): Promise<void>;
  deleteFile(relativePath: string): Promise<void>;
  /**
   * 同工作区内复制文件（目标父目录不存在则创建）。
   * SAF / 本地 FS 可走原生拷贝，避免经 JS 的整文件 base64。
   */
  copyFile(fromRelativePath: string, toRelativePath: string): Promise<void>;
  /**
   * 递归删除目录（含内容）。目录不存在视为成功。
   * Mobile 沙箱应走原生一次 rmdir，避免逐文件 IPC。
   */
  removeDir(relativePath: string): Promise<void>;
  listFiles(
    relativeDir: string,
    options?: { recursive?: boolean },
  ): Promise<string[]>;
  exists(relativePath: string): Promise<boolean>;
}

export interface WorkspaceBinding {
  id: string;
  label: string;
  pluginId: string;
  /** 远端仓库挂载点（provider config.path / D3 configRoot） */
  configRoot: string;
  config: StorageProviderConfig;
}

export interface WorkspaceConfig {
  schemaVersion: number;
  workspaceId: string;
  displayName: string;
  createdAt: string;
  bindings: WorkspaceBinding[];
}

export type LocalAssetSyncState =
  | 'local-only'
  | 'synced'
  | 'pending-push'
  | 'conflict';

export interface LocalAssetIndexEntry {
  id: string;
  relativePath: string;
  name: string;
  size: number;
  width: number;
  height: number;
  mimeType: string;
  tags: string[];
  description?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  bindingId?: string;
  remotePath?: string;
  syncState?: LocalAssetSyncState;
  /**
   * 相对上次成功同步，文件字节是否已变。
   * `true`：push 必须 upload；`false`：仅元数据变更可走 metadata；
   * 缺省（旧索引）按 upload 处理，避免漏传正文。
   */
  contentDirty?: boolean;
  /**
   * 路径变更（重命名/移动）后待删除的旧远端路径。
   * push 时与新路径 upload 一并提交；成功后清除。
   */
  pendingRemoteDelete?: string;
  /** REF-511 #141 */
  captureMetadata?: AssetCaptureMetadata;
}

export interface LocalListOptions {
  bindingId?: string;
  includeDeleted?: boolean;
  search?: string;
  /**
   * 仅返回该目录下的条目（`dir/` 前缀）。
   * 空/未传表示不限目录。
   */
  pathPrefix?: string;
  /**
   * 为 true 时只含直接子文件（不含子文件夹内文件）。
   * pathPrefix 未传时表示工作区根本层；未设 shallow 则不限深度。
   */
  shallow?: boolean;
  /** 排序后跳过的条数（默认 0） */
  offset?: number;
  /**
   * 排序后最多返回的条数。
   * 未传表示不截断。总数见 `listPage().total`。
   */
  limit?: number;
}

export interface LocalListPage {
  entries: LocalAssetIndexEntry[];
  /** 截断前的匹配总数 */
  total: number;
}

export interface LocalVault {
  readonly adapter: WorkspaceAdapter;
  open(): Promise<void>;
  getConfig(): WorkspaceConfig;
  list(options?: LocalListOptions): Promise<LocalAssetIndexEntry[]>;
  /** 与 list 相同过滤，额外返回截断前总数 */
  listPage(options?: LocalListOptions): Promise<LocalListPage>;
  getByPath(relativePath: string): Promise<LocalAssetIndexEntry | null>;
  importFile(
    source: File | string,
    targetRelativePath: string,
    meta?: Partial<LocalAssetIndexEntry>,
  ): Promise<LocalAssetIndexEntry>;
  updateMetadata(
    relativePath: string,
    patch: Partial<Pick<LocalAssetIndexEntry, 'name' | 'tags' | 'description'>>,
    options?: { skipPendingPush?: boolean },
  ): Promise<LocalAssetIndexEntry>;
  /**
   * 原地改写文件内容（如 Markdown editor）；更新 size / updatedAt；
   * 标记 contentDirty；已同步则标 pending-push；不自动 push。
   */
  writeContent(
    relativePath: string,
    data: Uint8Array,
  ): Promise<LocalAssetIndexEntry>;
  softDelete(relativePath: string): Promise<void>;
  /** 撤销软删除；原路径已有其他文件时拒绝覆盖 */
  restoreFile?(
    relativePath: string,
    data: Uint8Array,
    previous?: LocalAssetIndexEntry,
  ): Promise<LocalAssetIndexEntry>;
  /** 从索引移除并删除磁盘文件（同步路径归并等内部用途） */
  removeEntry(relativePath: string): Promise<void>;
  /** 列出已登记的空文件夹（及有文件的祖先由 index 派生） */
  listFolders(): Promise<string[]>;
  /** 新建空文件夹（仅本地） */
  createFolder(relativeDir: string): Promise<void>;
  /** 重命名/移动文件夹：更新空文件夹登记与 index 内相对路径（仅本地） */
  renameFolder(fromDir: string, toDir: string): Promise<number>;
  /** 删除文件夹：软删其下文件并移除空文件夹登记（仅本地） */
  deleteFolder(relativeDir: string): Promise<number>;
  /** 移动单个文件到目标目录（更新 relativePath；name=basename；仅本地） */
  moveFile(
    relativePath: string,
    targetDir: string,
  ): Promise<LocalAssetIndexEntry>;
  /**
   * 重命名文件（改磁盘 basename）。`name` 对齐为新 basename；
   * 已同步则记录 pendingRemoteDelete 并标 pending-push；不自动 push。
   */
  renameFile(
    relativePath: string,
    nextFileName: string,
  ): Promise<LocalAssetIndexEntry>;
  scan(): Promise<number>;
  updateSyncMeta(
    relativePath: string,
    patch: Partial<
      Pick<
        LocalAssetIndexEntry,
        | 'syncState'
        | 'remotePath'
        | 'bindingId'
        | 'pendingRemoteDelete'
        | 'contentDirty'
      >
    >,
  ): Promise<LocalAssetIndexEntry>;
  /** 写入 bindings；默认按 id 合并，replace 时整表替换（REF-607 P4 sourceStore 同步） */
  upsertBindings(
    bindings: WorkspaceBinding[],
    options?: { replace?: boolean },
  ): Promise<WorkspaceConfig>;
}

export type SyncDirection = 'push' | 'pull' | 'both';

export type SyncPushOperation =
  | { type: 'upload'; relativePath: string }
  | { type: 'delete'; relativePath: string; remotePath?: string }
  | { type: 'metadata'; relativePath: string };

export interface SyncConflict {
  relativePath: string;
  bindingId?: string;
  localRev?: string;
  remoteRev?: string;
  strategy?: 'lww' | 'manual';
  message?: string;
  recordedAt: string;
}

export interface SyncBindingStatus {
  cursor: string | null;
  lastSyncAt: string | null;
  pendingPush: number;
  treeRevision: string | null;
  dirtyFolders: string[];
}

export interface SyncStatusSummary {
  lastSyncAt: string | null;
  pendingPush: number;
  conflicts: number;
  bindings: Record<string, SyncBindingStatus>;
}

/** 同步进度阶段（用户文案用协商/拉取/推送，不暴露实现词） */
export type SyncProgressPhase = 'negotiate' | 'pull' | 'push';

export interface SyncProgressEvent {
  phase: SyncProgressPhase;
  /** 正在处理的工作区相对路径或文件夹键 */
  currentPath?: string;
  completed: number;
  total: number;
}

/** 预览清单中的用户可读动作 */
export type SyncPendingAction = 'upload' | 'update' | 'delete' | 'metadata';

export interface SyncPendingItem {
  relativePath: string;
  action: SyncPendingAction;
  size?: number;
  updatedAt?: string;
}

export interface SyncPreview {
  direction: SyncDirection;
  pendingPush: SyncPendingItem[];
  /** 拉取侧预计涉及的脏文件夹（工作区相对路径；`""` 为根） */
  dirtyFolders: string[];
  pullFolderEstimate: number;
  conflicts: number;
  /** 无法协商远端树时为 true（将走全量拉取） */
  legacyPull?: boolean;
}

export interface SyncPreviewOptions {
  bindingId?: string;
  direction?: SyncDirection;
}

/** pull：懒拉当前层（默认）或立即拉完全部脏夹 */
export type SyncPullMode = 'lazy' | 'all-dirty';

export interface SyncRunOptions {
  bindingId?: string;
  direction?: SyncDirection;
  /** 为 true 时推送全部未删除条目并覆盖远端。默认只推本地变更。 */
  overwriteRemote?: boolean;
  /**
   * pull 协商后立刻拉取的文件夹（工作区相对路径；`""` 为根层）。
   * 未传时默认拉根层；其余脏夹留给 syncFolder 懒加载。
   * `pullMode: 'all-dirty'` 时忽略本字段。
   */
  pathPrefix?: string;
  /**
   * pull 范围：`lazy`（默认）只浅拉 pathPrefix；`all-dirty` 立即拉完全部脏夹。
   */
  pullMode?: SyncPullMode;
  /** 同步过程进度回调（失败回调不影响同步） */
  onProgress?: (event: SyncProgressEvent) => void;
}

export interface SyncRunResult {
  pushed: number;
  pulled: number;
  conflicts: SyncConflict[];
  errors: Array<{ path: string; message: string }>;
  /** 协商后仍脏、待进夹再拉的目录 */
  dirtyFolders?: string[];
  skipped?: boolean;
  /** resetToRemote 时清除的本地独有条目数 */
  removed?: number;
  /**
   * 推送前发现远端 sync-tree 已相对本地上次同步前进。
   * 为 true 时不应推送，需先拉取。
   */
  remoteAhead?: boolean;
  /** 分阶段耗时（ms），诊断用；不参与同步语义 */
  timings?: Record<string, number>;
}

export interface SyncEngine {
  enqueuePush(op: SyncPushOperation): Promise<void>;
  /** 撤销删除后取消该路径尚未同步的删除操作，并加入上传队列 */
  enqueueRestore?(relativePath: string): Promise<void>;
  getStatus(bindingId?: string): Promise<SyncStatusSummary>;
  /** 只读预览即将推/拉的路径清单（确认前展示） */
  preview(options?: SyncPreviewOptions): Promise<SyncPreview>;
  run(options?: SyncRunOptions): Promise<SyncRunResult>;
  /** 拉取或推送单个文件夹（懒加载 / 局部同步） */
  syncFolder(
    folderPath: string,
    options?: { bindingId?: string; direction?: 'pull' | 'push' },
  ): Promise<SyncRunResult>;
  listDirtyFolders(bindingId?: string): Promise<string[]>;
  /**
   * 整库恢复到与远端一致（远端为检查点）。
   * 强制全量拉取并覆盖本地，删除远端没有的本地条目，清空推送队列与冲突。
   */
  resetToRemote(options?: { bindingId?: string }): Promise<SyncRunResult>;
}

export type WorkspaceMode = 'unset' | 'local';
