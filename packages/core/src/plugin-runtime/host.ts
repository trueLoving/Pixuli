/**
 * 宿主进程/平台服务与宿主能力。
 * 由 App 注入实现；插件只使用这里的统一接口，不直调 Electron/Capacitor。
 */
export interface PluginHostService {
  id: string;
  start(): void | Promise<void>;
  stop(): void | Promise<void>;
  getStatus?: () => unknown;
}

/** 宿主可按平台提供的能力名 */
export type HostCapabilityName = 'lanServer';

/** 宿主收到的局域网 HTTP 请求（路径与查询串，不含主机） */
export interface LanServerRequest {
  method: string;
  /** 例如 `/api/list?path=a` */
  url: string;
  headers: Record<string, string>;
  body?: Uint8Array;
}

export interface LanServerResponse {
  status: number;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
}

export type LanServerRequestHandler = (
  request: LanServerRequest,
) => LanServerResponse | Promise<LanServerResponse>;

export interface LanServerStartOptions {
  /** 首选端口；被占用时宿主向后尝试 */
  preferredPort?: number;
  handle: LanServerRequestHandler;
}

/** 已启动的局域网服务；插件卸载或应用退出时由宿主关闭 */
export interface LanServerHandle {
  readonly port: number;
  /** 本机可用于局域网访问的 IPv4 地址 */
  readonly addresses: readonly string[];
  stop(): Promise<void>;
}

/**
 * 局域网 HTTP 服务能力：宿主负责监听端口并把请求转给插件的处理函数。
 * 路由、鉴权和响应内容都由插件决定。
 */
export interface LanServerCapability {
  start(options: LanServerStartOptions): Promise<LanServerHandle>;
}

/**
 * 运行时能力检测。当前环境不提供某项能力时，对应字段为 `undefined`，
 * 插件据此降级，只停用依赖该能力的功能。
 */
export interface PluginHostCapabilities {
  has(name: HostCapabilityName): boolean;
  lanServer?: LanServerCapability;
}

export interface PluginHostApi {
  registerService(service: PluginHostService): void;
  unregisterService(id: string): boolean;
  getService(id: string): PluginHostService | undefined;
  listServiceIds(): string[];
  /** 当前环境提供的宿主能力 */
  capabilities: PluginHostCapabilities;
}

export interface PluginHostApiOptions {
  /** 宿主实现的能力；缺省表示当前环境没有任何可选能力 */
  lanServer?: LanServerCapability;
}

export function createUnavailableHostCapabilities(): PluginHostCapabilities {
  return {
    has: () => false,
  };
}

export function createPluginHostApi(
  options: PluginHostApiOptions = {},
): PluginHostApi {
  const services = new Map<string, PluginHostService>();
  const capabilities: PluginHostCapabilities = {
    has: name => name === 'lanServer' && options.lanServer !== undefined,
    ...(options.lanServer ? { lanServer: options.lanServer } : {}),
  };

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
    capabilities,
  };
}

/**
 * 按插件限定宿主能力。
 * 局域网服务目前只提供给随包插件；第三方插件看到的是“不支持”。
 * 插件启动的服务记录在该插件名下，卸载时由 `stopOwned` 关闭。
 */
export function scopePluginHostApi(
  host: PluginHostApi,
  pluginId: string,
  options: { allowLanServer: boolean },
): PluginHostApi & { stopOwnedLanServers(): Promise<void> } {
  const owned = new Set<LanServerHandle>();
  const base = host.capabilities.lanServer;
  const lanServer: LanServerCapability | undefined =
    base && options.allowLanServer
      ? {
          async start(startOptions) {
            const handle = await base.start(startOptions);
            let stopped = false;
            const tracked: LanServerHandle = {
              port: handle.port,
              addresses: handle.addresses,
              async stop() {
                if (stopped) return;
                stopped = true;
                owned.delete(tracked);
                await handle.stop();
              },
            };
            owned.add(tracked);
            return tracked;
          },
        }
      : undefined;

  return {
    registerService: service => host.registerService(service),
    unregisterService: id => host.unregisterService(id),
    getService: id => host.getService(id),
    listServiceIds: () => host.listServiceIds(),
    capabilities: {
      has: name => name === 'lanServer' && lanServer !== undefined,
      ...(lanServer ? { lanServer } : {}),
    },
    async stopOwnedLanServers() {
      const handles = [...owned];
      owned.clear();
      await Promise.all(
        handles.map(handle =>
          handle.stop().catch(error => {
            console.warn(
              `[plugins] stop LAN server of ${pluginId} failed:`,
              error,
            );
          }),
        ),
      );
    },
  };
}
