import type { PluginStateRecord } from '@pixuli/core/plugin-runtime';

const LEGACY_KEY = 'pixuli.plugin-legacy-external.v1';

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
    if (localStorage.getItem(LEGACY_KEY) !== null) return;
    const ids = records
      .filter(record => record.origin === 'external' && record.enabled)
      .map(record => record.id);
    localStorage.setItem(LEGACY_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

export function readLegacyEnabledExternalPlugins(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}
