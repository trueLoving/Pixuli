import {
  parseWorkspaceSessionsFileText,
  stringifyWorkspaceSessionsFile,
  type WorkspaceSessionsState,
} from '@pixuli/core/workspace-session';
import {
  readWorkspaceSessionsFileText,
  writeWorkspaceSessionsFileText,
} from '@/features/workspace/workspaceSessionsIo';

let cache: WorkspaceSessionsState | null = null;
let loaded = false;
let persistenceBlocked = false;
let persistQueue: Promise<void> = Promise.resolve();

export function isWorkspaceSessionsFileLoaded(): boolean {
  return loaded;
}

/** 文件尚未载入，或文件无法读取时，旧键仍作为临时落盘位置 */
export function shouldWriteLegacyWorkspaceSessions(): boolean {
  return !loaded || persistenceBlocked;
}

export function getCachedWorkspaceSessions(): WorkspaceSessionsState | null {
  return cache;
}

export function setCachedWorkspaceSessions(
  state: WorkspaceSessionsState,
): void {
  cache = state;
}

function enqueueWrite(state: WorkspaceSessionsState): Promise<void> {
  const text = stringifyWorkspaceSessionsFile(state);
  persistQueue = persistQueue
    .then(() => writeWorkspaceSessionsFileText(text))
    .catch(error => {
      console.warn('[workspace-sessions] persist failed:', error);
    });
  return persistQueue;
}

/** 会话变更后写入 workspace-sessions.json */
export function persistWorkspaceSessionsFile(
  state: WorkspaceSessionsState,
): void {
  cache = state;
  if (!loaded || persistenceBlocked) return;
  void enqueueWrite(state);
}

/**
 * 启动时读取 workspace-sessions.json。
 * 返回 null 表示文件不存在，调用方用旧 localStorage 迁移。
 * 文件无法读取或无法解析时，本次运行不写回。
 */
export async function readWorkspaceSessionsFile(): Promise<{
  state: WorkspaceSessionsState | null;
  missing: boolean;
}> {
  let result: { text: string | null; failed?: boolean };
  try {
    result = await readWorkspaceSessionsFileText();
  } catch (error) {
    console.warn('[workspace-sessions] read failed:', error);
    result = { text: null, failed: true };
  }

  loaded = true;

  if (result.failed) {
    persistenceBlocked = true;
    return { state: null, missing: false };
  }

  if (result.text == null) {
    persistenceBlocked = false;
    return { state: null, missing: true };
  }

  const parsed = parseWorkspaceSessionsFileText(result.text);
  if (!parsed) {
    console.warn(
      '[workspace-sessions] workspace-sessions.json 无法解析，本次不覆盖该文件',
    );
    persistenceBlocked = true;
    return { state: null, missing: false };
  }

  persistenceBlocked = false;
  return { state: parsed, missing: false };
}

export function writeMigratedWorkspaceSessionsFile(
  state: WorkspaceSessionsState,
): Promise<void> {
  cache = state;
  if (persistenceBlocked) return persistQueue;
  return enqueueWrite(state);
}

export function whenWorkspaceSessionsPersisted(): Promise<void> {
  return persistQueue;
}

export function resetWorkspaceSessionsPersistenceForTest(): void {
  cache = null;
  loaded = false;
  persistenceBlocked = false;
  persistQueue = Promise.resolve();
}
