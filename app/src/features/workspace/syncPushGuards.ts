/** vault list 条目中与「能否推送」相关的字段 */
export type PushableVaultEntry = {
  deletedAt?: string;
  remotePath?: string;
  syncState?: string;
};

/** 是否存在可推的本地条目（存活文件，或待删远端的墓碑） */
export function hasPushableVaultEntries(
  entries: readonly PushableVaultEntry[],
): boolean {
  return (
    entries.some(entry => !entry.deletedAt) ||
    entries.some(
      entry =>
        Boolean(entry.deletedAt) &&
        Boolean(entry.remotePath || entry.syncState === 'pending-push'),
    )
  );
}

/** push 且无本地可推条目、引擎也无 pendingPush 时跳过实际同步 */
export function shouldSkipEmptyPush(
  hasPushable: boolean,
  pendingPush: number,
): boolean {
  return !hasPushable && pendingPush === 0;
}
