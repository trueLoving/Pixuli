import { patchSettingsFile } from '../settings';
import type { SyncPullMode, WorkspaceAdapter } from './types';
import {
  readWorkspaceSettings,
  writeWorkspaceSettings,
} from './workspaceSettings';

/** 工作区 settings.json 中的 pull 默认范围键 */
export const SYNC_PULL_MODE_DEFAULT_KEY = 'sync.pullModeDefault' as const;

export const DEFAULT_SYNC_PULL_MODE: SyncPullMode = 'lazy';

export function isSyncPullMode(value: unknown): value is SyncPullMode {
  return value === 'lazy' || value === 'all-dirty';
}

/** 非法或缺失时回落 `lazy` */
export function parseSyncPullModeDefault(raw: unknown): SyncPullMode {
  return isSyncPullMode(raw) ? raw : DEFAULT_SYNC_PULL_MODE;
}

export async function readSyncPullModeDefault(
  adapter: WorkspaceAdapter,
): Promise<SyncPullMode> {
  const file = await readWorkspaceSettings(adapter);
  return parseSyncPullModeDefault(file[SYNC_PULL_MODE_DEFAULT_KEY]);
}

export async function writeSyncPullModeDefault(
  adapter: WorkspaceAdapter,
  mode: SyncPullMode,
): Promise<SyncPullMode> {
  const nextMode = parseSyncPullModeDefault(mode);
  const file = await readWorkspaceSettings(adapter);
  const next = patchSettingsFile(
    file,
    { [SYNC_PULL_MODE_DEFAULT_KEY]: nextMode },
    'workspace',
  );
  await writeWorkspaceSettings(adapter, next);
  return nextMode;
}
