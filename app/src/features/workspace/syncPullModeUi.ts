import {
  DEFAULT_SYNC_PULL_MODE,
  parseSyncPullModeDefault,
  readSyncPullModeDefault,
  writeSyncPullModeDefault,
  SYNC_PULL_MODE_DEFAULT_KEY,
  type SyncPullMode,
} from '@pixuli/core/vault';
import {
  getSetting,
  hasActiveWorkspaceForSettings,
  patchWorkspaceSettings,
  whenLayeredSettingsIdle,
} from '@/features/settings/layeredSettings';
import { getWorkspaceVault } from '@/features/workspace/workspaceRuntime';

/** 打开 pull 预览时的默认范围：合并设置，缺省 lazy */
export async function loadSyncPullModeDefault(): Promise<SyncPullMode> {
  try {
    if (hasActiveWorkspaceForSettings()) {
      await whenLayeredSettingsIdle();
      return parseSyncPullModeDefault(getSetting(SYNC_PULL_MODE_DEFAULT_KEY));
    }
    return await readSyncPullModeDefault(getWorkspaceVault().adapter);
  } catch {
    return DEFAULT_SYNC_PULL_MODE;
  }
}

/** 写入工作区 `sync.pullModeDefault`；当次预览里的改动不走这里 */
export async function saveSyncPullModeDefault(
  mode: SyncPullMode,
): Promise<SyncPullMode> {
  const next = parseSyncPullModeDefault(mode);
  if (hasActiveWorkspaceForSettings()) {
    await whenLayeredSettingsIdle();
    await patchWorkspaceSettings({ [SYNC_PULL_MODE_DEFAULT_KEY]: next });
    return next;
  }
  const saved = await writeSyncPullModeDefault(
    getWorkspaceVault().adapter,
    next,
  );
  return saved;
}
