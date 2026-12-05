/** 工作区会话信封（localStorage / 导出用） */
export const WORKSPACE_SESSIONS_KIND = 'pixuli-workspace-sessions' as const;

export const WORKSPACE_SESSIONS_SCHEMA_VERSION = 1 as const;

/**
 * 单个工作区会话（对应一个页签）。
 * SceneProfile 仍后置；远端绑定经 boundSourceIds 隔离。
 */
export type WorkspaceSessionRecord = {
  id: string;
  /** 页签/启动器展示名（默认取 folderLabel 或路径末段） */
  title: string;
  rootPath: string;
  workspaceId: string;
  folderLabel?: string;
  absolutePath?: string;
  /** 浏览记忆：相对路径；`''` = 库根 */
  selectedFolderPath: string;
  /** 该会话绑定的 sourceStore 源 id；未绑为 null */
  selectedSourceId: string | null;
  /**
   * 本会话绑定的远端源 id 列表（与全局源地址簿隔离）。
   * 空数组 = 本库未绑定远端；勿与「未迁移」混淆（解析缺省为 []）。
   */
  boundSourceIds: string[];
  /** 后置：会话级 SceneProfile */
  sceneProfileId: string | null;
  createdAt: number;
  updatedAt: number;
};

export type WorkspaceSessionsState = {
  version: typeof WORKSPACE_SESSIONS_SCHEMA_VERSION;
  activeSessionId: string | null;
  sessions: WorkspaceSessionRecord[];
};

/** 创建会话时的输入（id / 时间戳可省略） */
export type WorkspaceSessionCreateInput = {
  id?: string;
  title?: string;
  rootPath: string;
  workspaceId: string;
  folderLabel?: string;
  absolutePath?: string;
  selectedFolderPath?: string;
  selectedSourceId?: string | null;
  boundSourceIds?: string[];
  sceneProfileId?: string | null;
  createdAt?: number;
  updatedAt?: number;
};

/** 旧单根持久化（`pixuli.workspace.v1`）形状，仅迁移用 */
export type LegacyWorkspacePersistV1 = {
  rootPath: string;
  workspaceId: string;
  folderLabel?: string;
  absolutePath?: string;
};
