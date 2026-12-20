import {
  SettingsSchemaRegistry,
  emptyUserSettings,
  parsePluginSettingValue,
  patchSettingsFile,
  type PluginSettingDefinition,
  type SettingsFile,
} from '../settings';

/** 插件在 manifest `contributes` 下声明的内容 */
export interface PluginContributes {
  settings?: PluginSettingDefinition[];
  /** 设置键前缀；缺省 = pluginId。官方内置可用短前缀（如 `lanShare`） */
  settingsNamespace?: string;
}

/**
 * 插件读写自己命名空间内的设置（合并值：默认 < 用户 < 工作区）。
 * 插件不自己拼 settings.json 路径；写哪一层由该键的 scope 决定：
 * `workspace` → 当前工作区 `.pixuli/settings.json`；`application` / `machine` → 用户层。
 */
export interface PluginSettingsApi {
  /**
   * 等待当前工作区的设置层加载完毕。
   * 切换工作区后立刻读 `workspace` 级键前先 await，避免读到上一份 / 空值。
   */
  ready(): Promise<void>;
  /** 合并值；未写出或校验失败回退声明的默认值 */
  get<T = unknown>(key: string): T;
  /** 用户 / 工作区层是否显式写出过该键（区分「用户选了默认值」与「从未设置」） */
  isSet(key: string): boolean;
  /** 写入；`undefined` = 删除该键（恢复默认）。工作区级键无活动工作区时抛错 */
  set(key: string, value: unknown): Promise<void>;
  subscribe(listener: () => void): () => void;
}

/** App 实现；Runtime 在插件 load / unload 时登记与撤销 schema */
export interface PluginSettingsHost extends PluginSettingsApi {
  registerSchema(
    pluginId: string,
    namespace: string,
    definitions: readonly PluginSettingDefinition[],
  ): void;
  unregisterSchema(pluginId: string): void;
}

/** 限定插件只能读写自己命名空间内的键 */
export function scopePluginSettingsApi(
  host: PluginSettingsApi,
  namespace: string,
): PluginSettingsApi {
  const prefix = `${namespace}.`;
  const check = (key: string): string => {
    if (!key.startsWith(prefix)) {
      throw new Error(
        `Setting "${key}" is outside the plugin namespace "${namespace}"`,
      );
    }
    return key;
  };
  return {
    ready: () => host.ready(),
    get: <T = unknown>(key: string) => host.get<T>(check(key)),
    isSet: key => host.isSet(check(key)),
    set: (key, value) => host.set(check(key), value),
    subscribe: listener => host.subscribe(listener),
  };
}

/** 测试与无壳环境：不落盘，层信息只存内存 */
export function createMemoryPluginSettingsHost(): PluginSettingsHost {
  const registry = new SettingsSchemaRegistry();
  let user: SettingsFile = emptyUserSettings();
  let workspace: SettingsFile = emptyUserSettings();
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of [...listeners]) listener();
  };

  return {
    ready: async () => undefined,
    registerSchema(pluginId, namespace, definitions) {
      registry.register(pluginId, namespace, definitions);
      notify();
    },
    unregisterSchema(pluginId) {
      if (registry.list(pluginId).length === 0) return;
      registry.unregister(pluginId);
      notify();
    },
    get: <T = unknown>(key: string) =>
      registry.read({ user, workspace }, key).value as T,
    isSet: key => registry.read({ user, workspace }, key).isSet,
    async set(key, value) {
      const def = registry.get(key);
      if (!def) throw new Error(`Unknown plugin setting: ${key}`);
      if (value !== undefined && !parsePluginSettingValue(def, value).ok) {
        throw new Error(`Invalid value for setting ${key}`);
      }
      if (def.scope === 'workspace') {
        workspace = patchSettingsFile(
          workspace,
          { [key]: value },
          'workspace',
          registry.scopeOf,
        );
      } else {
        user = patchSettingsFile(
          user,
          { [key]: value },
          'user',
          registry.scopeOf,
        );
      }
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
