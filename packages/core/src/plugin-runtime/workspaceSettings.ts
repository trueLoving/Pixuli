import type { PluginAppApi } from './app';

/**
 * 插件工作区级配置：同步读、异步落 `.pixuli/plugins/<id>/data.json`。
 * 切换工作区时先回到默认值再加载新工作区的数据；无工作区时只改内存。
 */
export interface WorkspacePluginSettings<T extends object> {
  get(): T;
  set(patch: Partial<T>): void;
  /** 当前工作区数据加载完成 */
  whenReady(): Promise<void>;
  /** 设置写入，或工作区切换并加载完成后回调 */
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

export interface WorkspacePluginSettingsOptions<T extends object> {
  app: PluginAppApi;
  pluginId: string;
  defaults: T;
  /** 校验磁盘数据，丢弃非法字段 */
  parse(raw: unknown): Partial<T>;
}

export function createWorkspacePluginSettings<T extends object>(
  options: WorkspacePluginSettingsOptions<T>,
): WorkspacePluginSettings<T> {
  const { app, pluginId, defaults, parse } = options;
  const listeners = new Set<() => void>();
  let root = app.getWorkspaceSnapshot().workspaceRootPath;
  let value: T = { ...defaults };
  /** 加载完成前的写入，加载结果合并后不丢 */
  let pending: Partial<T> = {};
  let generation = 0;
  let ready: Promise<void> = Promise.resolve();

  const notify = () => {
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        /* ignore */
      }
    }
  };

  const load = (): Promise<void> => {
    const gen = ++generation;
    value = { ...defaults };
    pending = {};
    if (!root) {
      notify();
      return Promise.resolve();
    }
    return app
      .loadPluginData(pluginId)
      .then(raw => {
        if (gen !== generation) return;
        value = { ...defaults, ...(raw == null ? {} : parse(raw)), ...pending };
      })
      .catch(error => {
        console.warn(`[plugins] load ${pluginId} data failed:`, error);
      })
      .finally(() => {
        if (gen === generation) notify();
      });
  };

  ready = load();

  const unsubscribe = app.subscribeWorkspace(() => {
    const next = app.getWorkspaceSnapshot().workspaceRootPath;
    if (next === root) return;
    root = next;
    ready = load();
  });

  return {
    get: () => value,
    set(patch) {
      value = { ...value, ...patch };
      pending = { ...pending, ...patch };
      notify();
      const targetRoot = root;
      if (!targetRoot) return;
      void ready.then(() => {
        if (root !== targetRoot) return;
        app.savePluginData(pluginId, value).catch(error => {
          console.warn(`[plugins] save ${pluginId} data failed:`, error);
        });
      });
    },
    whenReady: () => ready,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      generation++;
      unsubscribe();
      listeners.clear();
    },
  };
}
