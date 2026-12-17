import type { PluginStateRecord } from '@pixuli/core/plugin-runtime';

const LEGACY_EXTERNAL_KEY = 'pixuli.plugin-legacy-external.v1';
/** LAN 先行按库时拍过的快照；读时仍合并 */
const LEGACY_OPTIONAL_FEATURE_KEY = 'pixuli.plugin-legacy-optional-feature.v1';
/** 官方可选（含 Gitee / LAN）统一快照 */
const LEGACY_OPTIONAL_KEY = 'pixuli.plugin-legacy-optional.v1';

/**
 * 升级前第三方启用态是全局的；首次启动新版本时记一份快照，
 * 供尚无 `.pixuli/plugins.json` 的工作区迁移，保证升级后表现不变。
 * 只记一次，之后全局状态不再代表第三方启用态。
 */
export function captureLegacyEnabledExternalPlugins(
  records: PluginStateRecord[],
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (localStorage.getItem(LEGACY_EXTERNAL_KEY) !== null) return;
    const ids = records
      .filter(record => record.origin === 'external' && record.enabled)
      .map(record => record.id);
    localStorage.setItem(LEGACY_EXTERNAL_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

/**
 * 官方可选（LAN / Gitee 等）此前走全局 setEnabled；改为按工作区后，
 * 在 registerBuiltin + 持久化 Storage seed 之后拍一次「已启用」快照，
 * 供无 plugins.json 的库迁移。
 */
export function captureLegacyEnabledOptionalFeatures(
  records: PluginStateRecord[],
  isWorkspaceScoped: (id: string) => boolean,
): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (localStorage.getItem(LEGACY_OPTIONAL_KEY) !== null) return;
    const ids = records
      .filter(record => record.enabled && isWorkspaceScoped(record.id))
      .map(record => record.id);
    localStorage.setItem(LEGACY_OPTIONAL_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

function readIdList(key: string): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

/** 无 plugins.json 时合并第三方 + 官方可选的升级前启用快照 */
export function readLegacyEnabledExternalPlugins(): string[] {
  const merged = new Set([
    ...readIdList(LEGACY_EXTERNAL_KEY),
    ...readIdList(LEGACY_OPTIONAL_FEATURE_KEY),
    ...readIdList(LEGACY_OPTIONAL_KEY),
  ]);
  return [...merged].sort();
}
