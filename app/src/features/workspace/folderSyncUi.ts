import type { SyncStatusSummary } from '@pixuli/core/vault';

/** 与 SyncEngine 文件夹键对齐：去首尾 `/` */
export function normalizeFolderSyncKey(
  path: string | null | undefined,
): string {
  return (path ?? '').replace(/^\/+|\/+$/g, '');
}

/** 该层是否仍有远端待拉取（用户文案：待更新） */
export function isFolderPendingUpdate(
  dirtyFolders: readonly string[],
  folderPath: string | null | undefined,
): boolean {
  return dirtyFolders.includes(normalizeFolderSyncKey(folderPath));
}

/** 从 sync status 取出当前 binding（或全部）的 dirtyFolders */
export function dirtyFoldersFromStatus(
  status: SyncStatusSummary,
  bindingId: string | undefined,
): string[] {
  if (bindingId) {
    return status.bindings[bindingId]?.dirtyFolders ?? [];
  }
  return [
    ...new Set(
      Object.values(status.bindings).flatMap(item => item.dirtyFolders),
    ),
  ].sort();
}

export type FolderPullStatus = 'pulling' | 'error';

export interface FolderPullState {
  folderKey: string;
  status: FolderPullStatus;
  errorMessage?: string;
}
