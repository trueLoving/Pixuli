import {
  parseWorkspaceModeFileText,
  stringifyWorkspaceModeFile,
  type PersistedWorkspaceMode,
} from '@/features/workspace/workspaceModeFile';
import {
  readWorkspaceModeFileText,
  writeWorkspaceModeFileText,
} from '@/features/workspace/workspaceModeIo';

let cache: PersistedWorkspaceMode | null = null;
let loaded = false;
let persistenceBlocked = false;
let persistQueue: Promise<void> = Promise.resolve();

export function isWorkspaceModeFileLoaded(): boolean {
  return loaded;
}

/** 文件尚未载入，或文件无法读取时，旧键仍作为临时落盘位置 */
export function shouldWriteLegacyWorkspaceMode(): boolean {
  return !loaded || persistenceBlocked;
}

export function getCachedWorkspaceMode(): PersistedWorkspaceMode | null {
  return cache;
}

export function setCachedWorkspaceMode(
  mode: PersistedWorkspaceMode | null,
): void {
  cache = mode;
}

function enqueueWrite(mode: PersistedWorkspaceMode | null): Promise<void> {
  const text = stringifyWorkspaceModeFile(mode);
  persistQueue = persistQueue
    .then(() => writeWorkspaceModeFileText(text))
    .catch(error => {
      console.warn('[workspace-mode] persist failed:', error);
    });
  return persistQueue;
}

/** 模式变更后写入 workspace-mode.json */
export function persistWorkspaceModeFile(
  mode: PersistedWorkspaceMode | null,
): void {
  cache = mode;
  if (!loaded || persistenceBlocked) return;
  void enqueueWrite(mode);
}

/**
 * 启动时读取 workspace-mode.json。
 * missing 为 true 表示文件不存在，调用方用旧 localStorage 迁移。
 * 文件无法读取或无法解析时，本次运行不写回。
 */
export async function readWorkspaceModeFile(): Promise<{
  mode: PersistedWorkspaceMode | null | undefined;
  missing: boolean;
}> {
  let result: { text: string | null; failed?: boolean };
  try {
    result = await readWorkspaceModeFileText();
  } catch (error) {
    console.warn('[workspace-mode] read failed:', error);
    result = { text: null, failed: true };
  }

  loaded = true;

  if (result.failed) {
    persistenceBlocked = true;
    return { mode: undefined, missing: false };
  }

  if (result.text == null) {
    persistenceBlocked = false;
    return { mode: undefined, missing: true };
  }

  const parsed = parseWorkspaceModeFileText(result.text);
  if (parsed === undefined) {
    console.warn(
      '[workspace-mode] workspace-mode.json 无法解析，本次不覆盖该文件',
    );
    persistenceBlocked = true;
    return { mode: undefined, missing: false };
  }

  persistenceBlocked = false;
  return { mode: parsed, missing: false };
}

export function writeMigratedWorkspaceModeFile(
  mode: PersistedWorkspaceMode | null,
): Promise<void> {
  cache = mode;
  if (persistenceBlocked) return persistQueue;
  return enqueueWrite(mode);
}

export function whenWorkspaceModePersisted(): Promise<void> {
  return persistQueue;
}

export function resetWorkspaceModePersistenceForTest(): void {
  cache = null;
  loaded = false;
  persistenceBlocked = false;
  persistQueue = Promise.resolve();
}
