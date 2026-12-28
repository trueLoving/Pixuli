import type { PluginSettingsHost } from '@pixuli/core/plugin-runtime';
import {
  SettingsSchemaRegistry,
  parsePluginSettingValue,
} from '@pixuli/core/settings';
import {
  getWorkspaceSettingsFile,
  patchWorkspaceSettings,
  subscribeLayeredSettings,
  whenLayeredSettingsIdle,
} from '@/features/settings/layeredSettings';
import {
  getCachedUserSettingsFile,
  patchUserSettings,
} from '@/features/settings/userShellSettings';

/** 已登记插件的设置 schema（Runtime 在 load / unload 时增删） */
export const pluginSettingsSchema = new SettingsSchemaRegistry();

/**
 * App 侧插件设置宿主：读 = 默认 < 用户 < 工作区（按键 scope 过滤层）；
 * 写 = `workspace` scope → `.pixuli/settings.json`，其余 → 用户层。
 * 函数内才访问 layeredSettings，避免与 Runtime 模块求值顺序耦合。
 */
export function createAppPluginSettingsHost(): PluginSettingsHost {
  const extraListeners = new Set<() => void>();
  const notifyExtra = () => {
    for (const listener of [...extraListeners]) listener();
  };
  const layers = () => ({
    user: getCachedUserSettingsFile(),
    workspace: getWorkspaceSettingsFile(),
  });

  return {
    ready: () => whenLayeredSettingsIdle(),
    registerSchema(pluginId, namespace, definitions) {
      pluginSettingsSchema.register(pluginId, namespace, definitions);
      notifyExtra();
    },
    unregisterSchema(pluginId) {
      if (pluginSettingsSchema.list(pluginId).length === 0) return;
      pluginSettingsSchema.unregister(pluginId);
      notifyExtra();
    },
    get: <T = unknown>(key: string) =>
      pluginSettingsSchema.read(layers(), key).value as T,
    isSet: key => pluginSettingsSchema.read(layers(), key).isSet,
    async set(key, value) {
      const def = pluginSettingsSchema.get(key);
      if (!def) throw new Error(`Unknown plugin setting: ${key}`);
      if (value !== undefined && !parsePluginSettingValue(def, value).ok) {
        throw new Error(`Invalid value for setting ${key}`);
      }
      if (def.scope === 'workspace') {
        await patchWorkspaceSettings({ [key]: value });
        return;
      }
      patchUserSettings({ [key]: value }, pluginSettingsSchema.scopeOf);
    },
    subscribe(listener) {
      extraListeners.add(listener);
      const off = subscribeLayeredSettings(listener);
      return () => {
        extraListeners.delete(listener);
        off();
      };
    },
  };
}
