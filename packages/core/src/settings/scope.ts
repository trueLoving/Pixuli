import { emptyUserSettings } from './userSettings';
import {
  USER_SETTINGS_SCHEMA,
  USER_SETTINGS_SCHEMA_VERSION,
  type SettingsFile,
  type SettingsLayer,
  type SettingsScope,
} from './types';

const MACHINE_KEYS = new Set(['lanShare.deviceName']);

export function isSettingsMetaKey(key: string): boolean {
  return key === '$schema' || key === 'schemaVersion';
}

/**
 * 键 scope：`app.*` → application；已知 machine 键；其余默认 workspace。
 * 插件 manifest 声明的 scope 经 SettingsSchemaRegistry.scopeOf 传入；未声明键按此推断。
 */
export function inferSettingScope(key: string): SettingsScope {
  if (key === 'app' || key.startsWith('app.')) return 'application';
  if (MACHINE_KEYS.has(key)) return 'machine';
  return 'workspace';
}

export type SettingScopeResolver = (key: string) => SettingsScope;

/** 该层是否允许写入 / 贡献合并此键；`scopeOf` 缺省按前缀推断，可传入插件 schema */
export function canWriteSettingToLayer(
  key: string,
  layer: SettingsLayer,
  scopeOf: SettingScopeResolver = inferSettingScope,
): boolean {
  if (isSettingsMetaKey(key)) return false;
  if (layer === 'user') return true;
  return scopeOf(key) === 'workspace';
}

/** 去掉该层不允许出现的键；保留信封元数据 */
export function sanitizeSettingsFile(
  file: SettingsFile,
  layer: SettingsLayer,
  scopeOf: SettingScopeResolver = inferSettingScope,
): SettingsFile {
  const out: SettingsFile = emptyUserSettings();
  if (
    typeof file.schemaVersion === 'number' &&
    Number.isFinite(file.schemaVersion)
  ) {
    out.schemaVersion = file.schemaVersion;
  }
  for (const [key, value] of Object.entries(file)) {
    if (!canWriteSettingToLayer(key, layer, scopeOf)) continue;
    out[key] = value;
  }
  return out;
}

export function sanitizeWorkspaceSettings(file: SettingsFile): SettingsFile {
  return sanitizeSettingsFile(file, 'workspace');
}

/** 按层写入补丁；非法层键忽略。undefined 删除该键。 */
export function patchSettingsFile(
  file: SettingsFile,
  patch: Record<string, unknown>,
  layer: SettingsLayer,
  scopeOf: SettingScopeResolver = inferSettingScope,
): SettingsFile {
  const next: SettingsFile = {
    ...file,
    $schema: USER_SETTINGS_SCHEMA,
    schemaVersion:
      typeof file.schemaVersion === 'number' &&
      Number.isFinite(file.schemaVersion)
        ? file.schemaVersion
        : USER_SETTINGS_SCHEMA_VERSION,
  };
  for (const [key, value] of Object.entries(patch)) {
    if (!canWriteSettingToLayer(key, layer, scopeOf)) continue;
    if (value === undefined) {
      delete next[key];
      continue;
    }
    next[key] = value;
  }
  return next;
}
