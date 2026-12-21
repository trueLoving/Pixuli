import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
  migrateLegacyWorkspaceToSessions,
  parseWorkspaceSessionsState,
  removeWorkspaceSession,
  workspaceSessionToLegacyPersist,
  type WorkspaceSessionsState,
} from '@pixuli/core/workspace-session';
import {
  getCachedWorkspaceSessions,
  isWorkspaceSessionsFileLoaded,
  persistWorkspaceSessionsFile,
  readWorkspaceSessionsFile,
  setCachedWorkspaceSessions,
  writeMigratedWorkspaceSessionsFile,
} from '@/features/workspace/workspaceSessionsPersistence';

const WORKSPACE_STORAGE_KEY = 'pixuli.workspace.v1';
const WORKSPACE_MODE_KEY = 'pixuli.workspaceMode.v1';
/** 多工作区会话表（页签数据模型）；与 v1 双写 */
const WORKSPACE_SESSIONS_KEY = 'pixuli.workspace-sessions.v1';

export type WorkspacePersist = {
  rootPath: string;
  workspaceId: string;
  folderLabel?: string;
  /** FSA 工作区解析到的本机绝对路径（若运行时曾成功获取） */
  absolutePath?: string;
};

export function saveWorkspaceModePref(
  mode: Exclude<import('@pixuli/core/vault').WorkspaceMode, 'unset'>,
): void {
  try {
    localStorage.setItem(WORKSPACE_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

function readSessionsRaw(): unknown {
  try {
    const raw = localStorage.getItem(WORKSPACE_SESSIONS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function readLegacyRaw(): unknown {
  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

type SessionsListener = () => void;
const sessionsListeners = new Set<SessionsListener>();

/** UI / store 订阅会话表变更（双写落盘后通知） */
export function subscribeWorkspaceSessions(
  listener: SessionsListener,
): () => void {
  sessionsListeners.add(listener);
  return () => {
    sessionsListeners.delete(listener);
  };
}

function emitSessionsChanged(): void {
  for (const listener of [...sessionsListeners]) {
    try {
      listener();
    } catch {
      // ignore
    }
  }
}

function writeSessionsState(state: WorkspaceSessionsState): void {
  setCachedWorkspaceSessions(state);
  // 权威数据写入 workspace-sessions.json；旧键保留为同步副本
  persistWorkspaceSessionsFile(state);
  try {
    localStorage.setItem(WORKSPACE_SESSIONS_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
  emitSessionsChanged();
}

function writeLegacyPersist(persist: WorkspacePersist): void {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(persist));
  } catch {
    // ignore
  }
}

function loadLegacyWorkspaceSessionsState(): WorkspaceSessionsState {
  return migrateLegacyWorkspaceToSessions(readSessionsRaw(), readLegacyRaw());
}

/** 加载会话表：文件载入后以内存中的会话表为准；否则读旧 localStorage */
export function loadWorkspaceSessionsState(): WorkspaceSessionsState {
  if (isWorkspaceSessionsFileLoaded()) {
    const cached = getCachedWorkspaceSessions();
    if (cached) return cached;
  }
  return loadLegacyWorkspaceSessionsState();
}

/**
 * 启动时载入 workspace-sessions.json。
 * 文件不存在时，从 pixuli.workspace-sessions.v1 和旧的 pixuli.workspace.v1 迁入。
 */
export async function hydrateWorkspaceSessions(): Promise<void> {
  const result = await readWorkspaceSessionsFile();
  if (result.state) {
    setCachedWorkspaceSessions(result.state);
    try {
      localStorage.setItem(
        WORKSPACE_SESSIONS_KEY,
        JSON.stringify(result.state),
      );
    } catch {
      // ignore
    }
    const legacy = workspaceSessionToLegacyPersist(result.state);
    if (legacy) {
      writeLegacyPersist(legacy);
    } else {
      try {
        localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  } else {
    const migrated = loadLegacyWorkspaceSessionsState();
    setCachedWorkspaceSessions(migrated);
    if (result.missing) {
      await writeMigratedWorkspaceSessionsFile(migrated);
      try {
        localStorage.setItem(WORKSPACE_SESSIONS_KEY, JSON.stringify(migrated));
      } catch {
        // ignore
      }
    }
  }
  emitSessionsChanged();
}

export function saveWorkspaceSessionsState(
  state: WorkspaceSessionsState,
): void {
  writeSessionsState(state);
  const legacy = workspaceSessionToLegacyPersist(state);
  if (legacy) {
    writeLegacyPersist(legacy);
  } else {
    try {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export function loadPersistedWorkspace(): WorkspacePersist | null {
  const state = loadWorkspaceSessionsState();
  const fromSessions = workspaceSessionToLegacyPersist(state);
  if (fromSessions) {
    // 确保迁移结果落盘，避免下次再迁
    if (
      !isWorkspaceSessionsFileLoaded() &&
      !parseWorkspaceSessionsState(readSessionsRaw())
    ) {
      writeSessionsState(state);
    }
    return fromSessions;
  }

  try {
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspacePersist;
    if (parsed?.rootPath) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePersistedWorkspace(
  rootPath: string,
  workspaceId: string,
  folderLabel?: string,
  absolutePath?: string,
): void {
  try {
    const existing = loadPersistedWorkspace();
    const nextAbsolute = absolutePath ?? existing?.absolutePath;
    const persist: WorkspacePersist = {
      rootPath,
      workspaceId,
      folderLabel,
      absolutePath: nextAbsolute,
    };
    writeLegacyPersist(persist);

    const sessions = activateWorkspaceSessionForRoot(
      loadWorkspaceSessionsState(),
      {
        rootPath,
        workspaceId,
        folderLabel,
        absolutePath: nextAbsolute,
      },
    );
    writeSessionsState(sessions);
  } catch {
    // ignore
  }
}

export function clearPersistedWorkspace(): void {
  try {
    const state = loadWorkspaceSessionsState();
    const activeId = state.activeSessionId;
    const next =
      activeId != null
        ? removeWorkspaceSession(state, activeId)
        : createEmptyWorkspaceSessionsState();
    if (next.sessions.length === 0) {
      setCachedWorkspaceSessions(next);
      persistWorkspaceSessionsFile(next);
      localStorage.removeItem(WORKSPACE_SESSIONS_KEY);
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      emitSessionsChanged();
    } else {
      saveWorkspaceSessionsState(next);
    }
    localStorage.removeItem(WORKSPACE_MODE_KEY);
  } catch {
    // ignore
  }
}

/** 卸下指定会话（不删磁盘）；返回更新后状态 */
export function removePersistedWorkspaceSession(
  sessionId: string,
): WorkspaceSessionsState {
  const next = removeWorkspaceSession(loadWorkspaceSessionsState(), sessionId);
  saveWorkspaceSessionsState(next);
  return next;
}

/** 根路径是否仍被任一会话引用（决定可否清理 FSA） */
export function isRootPathReferencedBySessions(rootPath: string): boolean {
  return loadWorkspaceSessionsState().sessions.some(
    session => session.rootPath === rootPath,
  );
}
