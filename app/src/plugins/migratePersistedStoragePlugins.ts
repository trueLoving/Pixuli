import type { PluginRuntime } from '@pixuli/core/plugin-runtime';
import { loadActiveStorageSession } from '@/features/settings/config/storageSession';
import { useSourceStore } from '@/features/settings/sourceStore';

/**
 * 若本机已有某 Storage 源 / 激活会话，则强制启用对应 builtin
 *（避免 defaultEnabled:false 的 Gitee 让老用户「源在、插件关」）。
 * 须在 sources.json 载入之后调用，连接列表以已载入的连接簿为准。
 */
export function enablePersistedStoragePlugins(runtime: PluginRuntime): void {
  const pluginIds = new Set<string>();

  const session = loadActiveStorageSession();
  if (session?.pluginId) {
    pluginIds.add(session.pluginId);
  }

  for (const source of useSourceStore.getState().sources) {
    if (source.pluginId) pluginIds.add(source.pluginId);
  }

  for (const id of pluginIds) {
    const manifest = runtime.getManifest(id);
    if (!manifest?.capabilities.includes('storage')) continue;
    const state = runtime.listStates().find(item => item.id === id);
    if (!state || state.enabled) continue;
    runtime.seedEnabled(id, true);
  }
}
