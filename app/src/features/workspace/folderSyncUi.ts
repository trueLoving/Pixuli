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

export type FolderPullStatus = 'pulling' | 'error';

export interface FolderPullState {
  folderKey: string;
  status: FolderPullStatus;
  errorMessage?: string;
}
