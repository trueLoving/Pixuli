import { parseWorkspaceSessionsState } from './parse';
import {
  WORKSPACE_SESSIONS_KIND,
  WORKSPACE_SESSIONS_SCHEMA_VERSION,
  type WorkspaceSessionsState,
} from './types';

/** 用户数据目录 `workspace-sessions.json` 的文件内容 */
export type WorkspaceSessionsFile = {
  kind: typeof WORKSPACE_SESSIONS_KIND;
  schemaVersion: typeof WORKSPACE_SESSIONS_SCHEMA_VERSION;
  activeSessionId: string | null;
  sessions: WorkspaceSessionsState['sessions'];
};

export function buildWorkspaceSessionsFile(
  state: WorkspaceSessionsState,
): WorkspaceSessionsFile {
  return {
    kind: WORKSPACE_SESSIONS_KIND,
    schemaVersion: WORKSPACE_SESSIONS_SCHEMA_VERSION,
    activeSessionId: state.activeSessionId,
    sessions: state.sessions,
  };
}

export function stringifyWorkspaceSessionsFile(
  state: WorkspaceSessionsState,
): string {
  return `${JSON.stringify(buildWorkspaceSessionsFile(state), null, 2)}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 解析 workspace-sessions.json。
 * 接受带 kind / schemaVersion 的文件格式，也接受旧 localStorage 中带 version 的会话表。
 * 无法识别时返回 null。
 */
export function parseWorkspaceSessionsFileText(
  text: string,
): WorkspaceSessionsState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!isRecord(raw)) return null;

  if (raw.kind !== undefined && raw.kind !== WORKSPACE_SESSIONS_KIND) {
    return null;
  }

  const version =
    raw.schemaVersion !== undefined ? raw.schemaVersion : raw.version;
  if (version !== WORKSPACE_SESSIONS_SCHEMA_VERSION) return null;
  if (!Array.isArray(raw.sessions)) return null;

  return parseWorkspaceSessionsState({
    version: WORKSPACE_SESSIONS_SCHEMA_VERSION,
    activeSessionId: raw.activeSessionId,
    sessions: raw.sessions,
  });
}
