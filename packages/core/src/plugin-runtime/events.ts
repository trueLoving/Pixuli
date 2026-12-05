/** 应用可 emit、插件可订阅的事件总线（Feature / 观测用） */
export type PluginEventHandler = (payload: unknown) => void;

/** 约定事件名（可扩展；总线本身不限制） */
export const PLUGIN_EVENT = {
  assetsMutated: 'assets:mutated',
  workspaceSynced: 'workspace:synced',
  /** 旁路可观测：App emit，operation-log Feature 订阅写入 */
  operationLogAdd: 'operation-log:add',
} as const;

export interface PluginEventBus {
  on(event: string, handler: PluginEventHandler): () => void;
  off(event: string, handler: PluginEventHandler): void;
  emit(event: string, payload?: unknown): void;
}

export function createPluginEventBus(): PluginEventBus {
  const handlers = new Map<string, Set<PluginEventHandler>>();

  return {
    on(event, handler) {
      let set = handlers.get(event);
      if (!set) {
        set = new Set();
        handlers.set(event, set);
      }
      set.add(handler);
      return () => {
        set!.delete(handler);
        if (set!.size === 0) handlers.delete(event);
      };
    },
    off(event, handler) {
      handlers.get(event)?.delete(handler);
    },
    emit(event, payload) {
      const set = handlers.get(event);
      if (!set) return;
      for (const handler of [...set]) {
        try {
          handler(payload);
        } catch {
          /* 单订阅方失败不阻断其它 */
        }
      }
    },
  };
}
