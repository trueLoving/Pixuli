import {
  parseWorkspaceViewsFileText,
  stringifyWorkspaceViewsFile,
} from '@/features/workspace/workspaceViewsFile';
import {
  readWorkspaceViewsFileText,
  writeWorkspaceViewsFileText,
} from '@/features/workspace/workspaceViewsIo';
import type { WorkspaceViewsState } from '@/features/workspace/workspaceViews';

let cache: WorkspaceViewsState | null = null;
let loaded = false;
let persistenceBlocked = false;
let persistQueue: Promise<void> = Promise.resolve();

export function isWorkspaceViewsFileLoaded(): boolean {
  return loaded;
}

/** 文件尚未载入，或文件无法读取时，旧键仍作为临时落盘位置 */
export function shouldWriteLegacyWorkspaceViews(): boolean {
  return !loaded || persistenceBlocked;
}

export function getCachedWorkspaceViews(): WorkspaceViewsState | null {
  return cache;
}

export function setCachedWorkspaceViews(state: WorkspaceViewsState): void {
  cache = state;
}

function enqueueWrite(state: WorkspaceViewsState): Promise<void> {
  const text = stringifyWorkspaceViewsFile(state);
  persistQueue = persistQueue
    .then(() => writeWorkspaceViewsFileText(text))
    .catch(error => {
      console.warn('[workspace-views] persist failed:', error);
    });
  return persistQueue;
}

/** 视图变更后写入 workspace-views.json */
export function persistWorkspaceViewsFile(state: WorkspaceViewsState): void {
  cache = state;
  if (!loaded || persistenceBlocked) return;
  void enqueueWrite(state);
}

/**
 * 启动时读取 workspace-views.json。
 * 返回 null 表示文件不存在，调用方用旧 localStorage 迁移。
 * 文件无法读取或无法解析时，本次运行不写回。
 */
export async function readWorkspaceViewsFile(): Promise<{
  state: WorkspaceViewsState | null;
  missing: boolean;
}> {
  let result: { text: string | null; failed?: boolean };
  try {
    result = await readWorkspaceViewsFileText();
  } catch (error) {
    console.warn('[workspace-views] read failed:', error);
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

  const parsed = parseWorkspaceViewsFileText(result.text);
  if (!parsed) {
    console.warn(
      '[workspace-views] workspace-views.json 无法解析，本次不覆盖该文件',
    );
    persistenceBlocked = true;
    return { state: null, missing: false };
  }

  persistenceBlocked = false;
  return { state: parsed, missing: false };
}

export function writeMigratedWorkspaceViewsFile(
  state: WorkspaceViewsState,
): Promise<void> {
  cache = state;
  if (persistenceBlocked) return persistQueue;
  return enqueueWrite(state);
}

export function whenWorkspaceViewsPersisted(): Promise<void> {
  return persistQueue;
}

export function resetWorkspaceViewsPersistenceForTest(): void {
  cache = null;
  loaded = false;
  persistenceBlocked = false;
  persistQueue = Promise.resolve();
}
