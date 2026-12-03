/**
 * 宿主进程/平台服务（如局域网 HTTP Host）。
 * 由 App 注入实现；插件只 registerService，不直调 Electron/Capacitor。
 */
export interface PluginHostService {
  id: string;
  start(): void | Promise<void>;
  stop(): void | Promise<void>;
  getStatus?: () => unknown;
}

export interface PluginHostApi {
  registerService(service: PluginHostService): void;
  unregisterService(id: string): boolean;
  getService(id: string): PluginHostService | undefined;
  listServiceIds(): string[];
}

export function createPluginHostApi(): PluginHostApi {
  const services = new Map<string, PluginHostService>();

  return {
    registerService(service) {
      services.set(service.id, service);
    },
    unregisterService(id) {
      return services.delete(id);
    },
    getService(id) {
      return services.get(id);
    },
    listServiceIds() {
      return [...services.keys()];
    },
  };
}
