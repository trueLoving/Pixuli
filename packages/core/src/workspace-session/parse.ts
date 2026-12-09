import { createEmptyWorkspaceSessionsState } from './state';
import type { WorkspaceSessionRecord, WorkspaceSessionsState } from './types';
import { WORKSPACE_SESSIONS_SCHEMA_VERSION } from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSession(raw: unknown): WorkspaceSessionRecord | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null;
  if (typeof raw.rootPath !== 'string' || !raw.rootPath) return null;
  if (typeof raw.workspaceId !== 'string' || !raw.workspaceId) return null;

  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : raw.rootPath;
  const folderLabel =
    typeof raw.folderLabel === 'string' && raw.folderLabel.trim()
      ? raw.folderLabel.trim()
      : undefined;
  const absolutePath =
    typeof raw.absolutePath === 'string' && raw.absolutePath
      ? raw.absolutePath
      : undefined;
  const selectedFolderPath =
    typeof raw.selectedFolderPath === 'string' ? raw.selectedFolderPath : '';
  const selectedSourceId =
    typeof raw.selectedSourceId === 'string' && raw.selectedSourceId
      ? raw.selectedSourceId
      : null;
  const boundSourceIds = Array.isArray(raw.boundSourceIds)
    ? [
        ...new Set(
          raw.boundSourceIds.filter(
            (id): id is string => typeof id === 'string' && Boolean(id.trim()),
          ),
        ),
      ]
    : [];
  const sceneProfileId =
    typeof raw.sceneProfileId === 'string' && raw.sceneProfileId
      ? raw.sceneProfileId
      : null;
  const createdAt =
    typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
      ? raw.createdAt
      : Date.now();
  const updatedAt =
    typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
      ? raw.updatedAt
      : createdAt;

  return {
    id: raw.id.trim(),
    title,
    rootPath: raw.rootPath,
    workspaceId: raw.workspaceId,
    folderLabel,
    absolutePath,
    selectedFolderPath,
    selectedSourceId,
    boundSourceIds,
    sceneProfileId,
    createdAt,
    updatedAt,
  };
}

/** 解析持久化 JSON；非法则 null（调用方再迁旧格式） */
export function parseWorkspaceSessionsState(
  data: unknown,
): WorkspaceSessionsState | null {
  if (!isRecord(data)) return null;
  if (data.version !== WORKSPACE_SESSIONS_SCHEMA_VERSION) return null;
  if (!Array.isArray(data.sessions)) return null;

  const sessions: WorkspaceSessionRecord[] = [];
  for (const item of data.sessions) {
    const parsed = parseSession(item);
    if (parsed) sessions.push(parsed);
  }

  let activeSessionId: string | null = null;
  if (typeof data.activeSessionId === 'string' && data.activeSessionId) {
    activeSessionId = sessions.some(s => s.id === data.activeSessionId)
      ? data.activeSessionId
      : null;
  }

  return {
    version: WORKSPACE_SESSIONS_SCHEMA_VERSION,
    activeSessionId,
    sessions,
  };
}

export function ensureWorkspaceSessionsState(
  data: unknown,
): WorkspaceSessionsState {
  return (
    parseWorkspaceSessionsState(data) ?? createEmptyWorkspaceSessionsState()
  );
}
