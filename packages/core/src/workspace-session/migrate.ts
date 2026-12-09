import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
} from './state';
import type { LegacyWorkspacePersistV1, WorkspaceSessionsState } from './types';
import { parseWorkspaceSessionsState } from './parse';

function isLegacyV1(value: unknown): value is LegacyWorkspacePersistV1 {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.rootPath === 'string' &&
    Boolean(record.rootPath) &&
    typeof record.workspaceId === 'string' &&
    Boolean(record.workspaceId)
  );
}

/**
 * 将旧单根 `pixuli.workspace.v1` 迁成会话表。
 * 已有合法会话表时原样返回（不覆盖多会话）。
 */
export function migrateLegacyWorkspaceToSessions(
  sessionsRaw: unknown,
  legacyRaw: unknown,
): WorkspaceSessionsState {
  const existing = parseWorkspaceSessionsState(sessionsRaw);
  if (existing && existing.sessions.length > 0) {
    return existing;
  }

  if (!isLegacyV1(legacyRaw)) {
    return existing ?? createEmptyWorkspaceSessionsState();
  }

  const base = existing ?? createEmptyWorkspaceSessionsState();
  return activateWorkspaceSessionForRoot(base, {
    rootPath: legacyRaw.rootPath,
    workspaceId: legacyRaw.workspaceId,
    folderLabel: legacyRaw.folderLabel,
    absolutePath: legacyRaw.absolutePath,
  });
}

/** 活动会话 → 旧单根形状（兼容现有 initialize 读路径） */
export function workspaceSessionToLegacyPersist(
  state: WorkspaceSessionsState,
): LegacyWorkspacePersistV1 | null {
  const activeId = state.activeSessionId;
  const session =
    (activeId ? state.sessions.find(s => s.id === activeId) : undefined) ??
    state.sessions[0];
  if (!session) return null;
  return {
    rootPath: session.rootPath,
    workspaceId: session.workspaceId,
    folderLabel: session.folderLabel,
    absolutePath: session.absolutePath,
  };
}
