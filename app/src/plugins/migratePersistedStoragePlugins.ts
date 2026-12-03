import type { PluginRuntime } from '@pixuli/core/plugin-runtime';
import { loadActiveStorageSession } from '@/features/settings/config/storageSession';

const SOURCES_KEY = 'pixuli.sources.v3';

/**
 * 若本机已有某 Storage 源 / 激活会话，则强制启用对应 builtin
 *（避免 defaultEnabled:false 的 Gitee 让老用户「源在、插件关」）。
 * 须在 registerBuiltin 之后、startSync 之前调用。
 */
export function enablePersistedStoragePlugins(runtime: PluginRuntime): void {
  const pluginIds = new Set<string>();

  const session = loadActiveStorageSession();
  if (session?.pluginId) {
    pluginIds.add(session.pluginId);
  }

  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(SOURCES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          for (const row of parsed) {
            if (
              row &&
              typeof row === 'object' &&
              typeof (row as { pluginId?: unknown }).pluginId === 'string'
            ) {
              pluginIds.add((row as { pluginId: string }).pluginId);
            }
          }
        }
      }
    } catch {
      /* ignore */
    }
  }

  for (const id of pluginIds) {
    const manifest = runtime.getManifest(id);
    if (!manifest?.capabilities.includes('storage')) continue;
    const state = runtime.listStates().find(item => item.id === id);
    if (!state || state.enabled) continue;
    runtime.seedEnabled(id, true);
  }
}
