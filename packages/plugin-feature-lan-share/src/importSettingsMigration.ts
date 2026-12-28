import type { PluginApi } from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from './manifest';
import { isTransferImportStrategy } from './importStrategy';
import {
  IMPORT_STRATEGY_KEY,
  IMPORT_TARGET_FOLDER_KEY,
} from './transferImportStore';

type MigrationApi = Pick<PluginApi, 'app' | 'settings'>;

const LEGACY_FIELDS = ['targetFolder', 'strategy'] as const;

/**
 * 旧版把导入偏好存在 `.pixuli/plugins/<id>/data.json`（`targetFolder` / `strategy`）。
 * 当前工作区的设置里尚未写出时迁入一次，随后清掉旧字段，避免「恢复默认」后又被迁回。
 * 任何失败都吞掉，不影响插件加载。
 */
export async function migrateLegacyImportSettings(
  api: MigrationApi,
): Promise<void> {
  const root = api.app.getWorkspaceSnapshot().workspaceRootPath;
  if (!root) return;
  try {
    await api.settings.ready();
    const raw = await api.app.loadPluginData(lanShareManifest.id);
    if (!raw || typeof raw !== 'object') return;
    const legacy = raw as Record<string, unknown>;
    if (!LEGACY_FIELDS.some(field => field in legacy)) return;
    // 迁移期间切换了工作区：放弃，下次切回再迁
    if (api.app.getWorkspaceSnapshot().workspaceRootPath !== root) return;

    if (
      typeof legacy.targetFolder === 'string' &&
      !api.settings.isSet(IMPORT_TARGET_FOLDER_KEY)
    ) {
      await api.settings.set(IMPORT_TARGET_FOLDER_KEY, legacy.targetFolder);
    }
    if (
      typeof legacy.strategy === 'string' &&
      isTransferImportStrategy(legacy.strategy) &&
      !api.settings.isSet(IMPORT_STRATEGY_KEY)
    ) {
      await api.settings.set(IMPORT_STRATEGY_KEY, legacy.strategy);
    }

    const rest = { ...legacy };
    for (const field of LEGACY_FIELDS) delete rest[field];
    await api.app.savePluginData(lanShareManifest.id, rest);
  } catch (error) {
    console.warn('[lan-share] migrate import settings failed:', error);
  }
}
