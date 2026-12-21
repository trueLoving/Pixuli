import {
  createPluginHostApi,
  type LanServerCapability,
  type LanServerRequest,
  type LanServerRequestHandler,
  type LanServerResponse,
  type PluginHostApi,
} from '@pixuli/core/plugin-runtime';

/** preload 暴露的通用宿主能力通道（仅 Desktop） */
interface LanServerBridge {
  start(options: {
    preferredPort?: number;
  }): Promise<
    | { ok: true; id: string; port: number; addresses: string[] }
    | { ok: false; error: string }
  >;
  stop(id: string): Promise<void>;
  onRequest(
    listener: (payload: {
      serverId: string;
      requestId: string;
      request: LanServerRequest;
    }) => void,
  ): () => void;
  respond(requestId: string, response: LanServerResponse): void;
}

declare global {
  interface Window {
    pixuliHostAPI?: {
      lanServer?: LanServerBridge;
    };
  }
}

function createLanServerCapability(
  bridge: LanServerBridge,
): LanServerCapability {
  const handlers = new Map<string, LanServerRequestHandler>();
  let unsubscribe: (() => void) | null = null;

  const ensureListener = () => {
    if (unsubscribe) return;
    unsubscribe = bridge.onRequest(({ serverId, requestId, request }) => {
      const handler = handlers.get(serverId);
      if (!handler) {
        bridge.respond(requestId, { status: 503, body: 'No request handler' });
        return;
      }
      void Promise.resolve()
        .then(() => handler(request))
        .then(
          response => bridge.respond(requestId, response),
          error =>
            bridge.respond(requestId, {
              status: 500,
              body: error instanceof Error ? error.message : 'Internal error',
            }),
        );
    });
  };

  return {
    async start({ preferredPort, handle }) {
      ensureListener();
      const result = await bridge.start({ preferredPort });
      if (!result.ok) throw new Error(result.error);
      handlers.set(result.id, handle);
      let stopped = false;
      return {
        port: result.port,
        addresses: result.addresses,
        async stop() {
          if (stopped) return;
          stopped = true;
          handlers.delete(result.id);
          await bridge.stop(result.id);
        },
      };
    },
  };
}

/** App 注入 PluginRuntime 的宿主 API；按当前环境实际提供的能力装配 */
export function createAppPluginHostApi(): PluginHostApi {
  const bridge =
    typeof window !== 'undefined' ? window.pixuliHostAPI?.lanServer : undefined;
  return createPluginHostApi(
    bridge ? { lanServer: createLanServerCapability(bridge) } : {},
  );
}
