import { createWorkspaceSessionId } from './id';
import { defaultWorkspaceSessionTitle } from './title';
import type {
  WorkspaceSessionCreateInput,
  WorkspaceSessionRecord,
  WorkspaceSessionsState,
} from './types';
import { WORKSPACE_SESSIONS_SCHEMA_VERSION } from './types';

export function createEmptyWorkspaceSessionsState(): WorkspaceSessionsState {
  return {
    version: WORKSPACE_SESSIONS_SCHEMA_VERSION,
    activeSessionId: null,
    sessions: [],
  };
}

export function createWorkspaceSessionRecord(
  input: WorkspaceSessionCreateInput,
): WorkspaceSessionRecord {
  const now = Date.now();
  const folderLabel = input.folderLabel?.trim() || undefined;
  return {
    id: input.id?.trim() || createWorkspaceSessionId(),
    title:
      input.title?.trim() ||
      defaultWorkspaceSessionTitle({
        folderLabel,
        rootPath: input.rootPath,
      }),
    rootPath: input.rootPath,
    workspaceId: input.workspaceId,
    folderLabel,
    absolutePath: input.absolutePath,
    selectedFolderPath: input.selectedFolderPath ?? '',
    selectedSourceId:
      input.selectedSourceId === undefined ? null : input.selectedSourceId,
    boundSourceIds: Array.isArray(input.boundSourceIds)
      ? [...new Set(input.boundSourceIds.filter(Boolean))]
      : [],
    sceneProfileId:
      input.sceneProfileId === undefined ? null : input.sceneProfileId,
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };
}

export function getActiveWorkspaceSession(
  state: WorkspaceSessionsState,
): WorkspaceSessionRecord | null {
  if (!state.activeSessionId) return null;
  return state.sessions.find(s => s.id === state.activeSessionId) ?? null;
}

export function findWorkspaceSessionByRootPath(
  state: WorkspaceSessionsState,
  rootPath: string,
): WorkspaceSessionRecord | null {
  return state.sessions.find(s => s.rootPath === rootPath) ?? null;
}

export function upsertWorkspaceSession(
  state: WorkspaceSessionsState,
  record: WorkspaceSessionRecord,
): WorkspaceSessionsState {
  const index = state.sessions.findIndex(s => s.id === record.id);
  const sessions =
    index >= 0
      ? state.sessions.map((s, i) => (i === index ? record : s))
      : [...state.sessions, record];
  return { ...state, sessions };
}

export function patchWorkspaceSession(
  state: WorkspaceSessionsState,
  id: string,
  patch: Partial<
    Omit<WorkspaceSessionRecord, 'id' | 'createdAt'> & { updatedAt?: number }
  >,
): WorkspaceSessionsState {
  const index = state.sessions.findIndex(s => s.id === id);
  if (index < 0) return state;
  const current = state.sessions[index];
  const next: WorkspaceSessionRecord = {
    ...current,
    ...patch,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: patch.updatedAt ?? Date.now(),
  };
  return upsertWorkspaceSession(state, next);
}

/**
 * 卸下会话（不删磁盘库）。
 * 若关闭的是活动会话，活动指针落到列表中仍存在的最近一条（updatedAt 最大），否则 null。
 */
export function removeWorkspaceSession(
  state: WorkspaceSessionsState,
  id: string,
): WorkspaceSessionsState {
  const sessions = state.sessions.filter(s => s.id !== id);
  if (state.activeSessionId !== id) {
    return { ...state, sessions };
  }
  if (sessions.length === 0) {
    return { ...state, sessions, activeSessionId: null };
  }
  const nextActive = [...sessions].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  return { ...state, sessions, activeSessionId: nextActive.id };
}

export function setActiveWorkspaceSession(
  state: WorkspaceSessionsState,
  id: string | null,
): WorkspaceSessionsState {
  if (id === null) {
    return { ...state, activeSessionId: null };
  }
  if (!state.sessions.some(s => s.id === id)) {
    return state;
  }
  return {
    ...state,
    activeSessionId: id,
    sessions: state.sessions.map(s =>
      s.id === id ? { ...s, updatedAt: Date.now() } : s,
    ),
  };
}

/**
 * 按本机根 upsert 并设为活动（单根 App 双写 / 打开库用）。
 * 同 rootPath 已存在则更新字段并激活；否则新建。
 */
export function activateWorkspaceSessionForRoot(
  state: WorkspaceSessionsState,
  input: WorkspaceSessionCreateInput,
): WorkspaceSessionsState {
  const existing = findWorkspaceSessionByRootPath(state, input.rootPath);
  const now = Date.now();
  const record = createWorkspaceSessionRecord({
    ...input,
    id: existing?.id,
    title: input.title ?? existing?.title,
    selectedFolderPath:
      input.selectedFolderPath ?? existing?.selectedFolderPath ?? '',
    selectedSourceId:
      input.selectedSourceId !== undefined
        ? input.selectedSourceId
        : (existing?.selectedSourceId ?? null),
    boundSourceIds:
      input.boundSourceIds !== undefined
        ? input.boundSourceIds
        : (existing?.boundSourceIds ?? []),
    sceneProfileId:
      input.sceneProfileId !== undefined
        ? input.sceneProfileId
        : (existing?.sceneProfileId ?? null),
    createdAt: existing?.createdAt,
    updatedAt: now,
  });
  const withUpsert = upsertWorkspaceSession(state, record);
  return setActiveWorkspaceSession(withUpsert, record.id);
}
