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
  shouldWriteLegacyWorkspaceSessions,
  setCachedWorkspaceSessions,
  writeMigratedWorkspaceSessionsFile,
} from '@/features/workspace/workspaceSessionsPersistence';
import type { PersistedWorkspaceMode } from '@/features/workspace/workspaceModeFile';
import {
  getCachedWorkspaceMode,
  isWorkspaceModeFileLoaded,
  persistWorkspaceModeFile,
  readWorkspaceModeFile,
  setCachedWorkspaceMode,
  shouldWriteLegacyWorkspaceMode,
  writeMigratedWorkspaceModeFile,
} from '@/features/workspace/workspaceModePersistence';

const WORKSPACE_STORAGE_KEY = 'pixuli.workspace.v1';
const WORKSPACE_MODE_KEY = 'pixuli.workspaceMode.v1';
/** 旧的多工作区会话表；仅在新文件不存在时作为迁移来源 */
const WORKSPACE_SESSIONS_KEY = 'pixuli.workspace-sessions.v1';

export type WorkspacePersist = {
  rootPath: string;
  workspaceId: string;
  folderLabel?: string;
  /** FSA 工作区解析到的本机绝对路径（若运行时曾成功获取） */
  absolutePath?: string;
};

function readLegacyWorkspaceMode(): PersistedWorkspaceMode | null {
  try {
    return localStorage.getItem(WORKSPACE_MODE_KEY) === 'local'
      ? 'local'
      : null;
  } catch {
    return null;
  }
}

/** 加载工作区模式：文件载入后以内存为准；否则读旧 localStorage */
export function loadWorkspaceModePref(): PersistedWorkspaceMode | null {
  if (isWorkspaceModeFileLoaded()) {
    return getCachedWorkspaceMode();
  }
  return readLegacyWorkspaceMode();
}

/**
 * 启动时载入 workspace-mode.json。
 * 文件不存在时，从 pixuli.workspaceMode.v1 迁入。
 */
export async function hydrateWorkspaceMode(): Promise<void> {
  const result = await readWorkspaceModeFile();
  if (!result.missing && result.mode !== undefined) {
    setCachedWorkspaceMode(result.mode);
    return;
  }
  const migrated = readLegacyWorkspaceMode();
  setCachedWorkspaceMode(migrated);
  if (result.missing) {
    await writeMigratedWorkspaceModeFile(migrated);
  }
}

export function saveWorkspaceModePref(
  mode: Exclude<import('@pixuli/core/vault').WorkspaceMode, 'unset'>,
): void {
  setCachedWorkspaceMode(mode);
  persistWorkspaceModeFile(mode);
  if (shouldWriteLegacyWorkspaceMode()) {
    try {
      localStorage.setItem(WORKSPACE_MODE_KEY, mode);
    } catch {
      // ignore
    }
  }
}

function clearWorkspaceModePref(): void {
  setCachedWorkspaceMode(null);
  persistWorkspaceModeFile(null);
  if (shouldWriteLegacyWorkspaceMode()) {
    try {
      localStorage.removeItem(WORKSPACE_MODE_KEY);
    } catch {
      // ignore
    }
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

/** UI / store 订阅会话表变更 */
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
  // 权威数据写入 workspace-sessions.json
  persistWorkspaceSessionsFile(state);
  if (shouldWriteLegacyWorkspaceSessions()) {
    try {
      localStorage.setItem(WORKSPACE_SESSIONS_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }
  emitSessionsChanged();
}

function writeLegacyPersist(persist: WorkspacePersist): void {
  if (!shouldWriteLegacyWorkspaceSessions()) return;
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
  } else {
    const migrated = loadLegacyWorkspaceSessionsState();
    setCachedWorkspaceSessions(migrated);
    if (result.missing) {
      await writeMigratedWorkspaceSessionsFile(migrated);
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
  } else if (shouldWriteLegacyWorkspaceSessions()) {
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

  // 会话文件已载入且为空时，以文件为准，不再从旧的单工作区记录恢复
  if (!shouldWriteLegacyWorkspaceSessions()) return null;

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
    writeLegacyPersist(persist);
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
      if (shouldWriteLegacyWorkspaceSessions()) {
        localStorage.removeItem(WORKSPACE_SESSIONS_KEY);
        localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      }
      emitSessionsChanged();
    } else {
      saveWorkspaceSessionsState(next);
    }
    clearWorkspaceModePref();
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
