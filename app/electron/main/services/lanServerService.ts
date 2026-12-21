import { ipcMain, type WebContents } from 'electron';
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import * as os from 'node:os';

/**
 * 通用局域网 HTTP 服务（宿主能力 `lanServer`）。
 * 主进程只负责监听端口、收集请求并写回响应；请求怎么处理由页面中的插件决定。
 * 这里不包含任何具体插件的路由或业务。
 */

export const LAN_SERVER_CHANNELS = {
  start: 'host:lanServer:start',
  stop: 'host:lanServer:stop',
  request: 'host:lanServer:request',
  response: 'host:lanServer:response',
} as const;

const MAX_REQUEST_BODY_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 120_000;
const PORT_ATTEMPTS = 20;

interface HostedServer {
  id: string;
  owner: WebContents;
  server: Server;
  port: number;
}

interface PendingRequest {
  serverId: string;
  resolve: (response: LanServerIpcResponse) => void;
  timer: NodeJS.Timeout;
}

interface LanServerIpcResponse {
  status: number;
  headers?: Record<string, string>;
  body?: Uint8Array | string;
}

const servers = new Map<string, HostedServer>();
const pending = new Map<string, PendingRequest>();
let nextServerId = 1;
let nextRequestId = 1;

function listLanAddresses(): string[] {
  const result: string[] = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      result.push(entry.address);
    }
  }
  return result.sort();
}

async function readBody(req: IncomingMessage): Promise<Uint8Array | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_REQUEST_BODY_BYTES) {
      throw new Error('Request body too large');
    }
    chunks.push(buf);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

function headersOf(req: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') out[key] = value;
    else if (Array.isArray(value)) out[key] = value.join(', ');
  }
  return out;
}

function dispatch(
  hosted: HostedServer,
  request: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: Uint8Array;
  },
): Promise<LanServerIpcResponse> {
  if (hosted.owner.isDestroyed()) {
    return Promise.resolve({ status: 503, body: 'Plugin host unavailable' });
  }
  const requestId = `${hosted.id}:${nextRequestId++}`;
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      pending.delete(requestId);
      resolve({ status: 504, body: 'Plugin request timed out' });
    }, REQUEST_TIMEOUT_MS);
    pending.set(requestId, { serverId: hosted.id, resolve, timer });
    hosted.owner.send(LAN_SERVER_CHANNELS.request, {
      serverId: hosted.id,
      requestId,
      request,
    });
  });
}

function failPending(serverId: string): void {
  for (const [id, item] of pending) {
    if (item.serverId !== serverId) continue;
    clearTimeout(item.timer);
    pending.delete(id);
    item.resolve({ status: 503, body: 'Server stopped' });
  }
}

async function closeServer(server: Server): Promise<void> {
  await new Promise<void>(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    // close() 会等待 keep-alive 连接；主动断开，避免停止时卡住
    try {
      server.closeAllConnections();
    } catch {
      try {
        server.closeIdleConnections();
      } catch {
        // ignore
      }
    }
    const timer = setTimeout(finish, 1500);
    server.close(() => {
      clearTimeout(timer);
      finish();
    });
  });
}

async function stopHosted(id: string): Promise<void> {
  const hosted = servers.get(id);
  if (!hosted) return;
  servers.delete(id);
  failPending(id);
  await closeServer(hosted.server);
}

function writeResponse(
  req: IncomingMessage,
  res: ServerResponse,
  response: LanServerIpcResponse,
): void {
  const status =
    Number.isInteger(response.status) &&
    response.status >= 100 &&
    response.status <= 599
      ? response.status
      : 500;
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(response.headers ?? {})) {
    if (typeof value === 'string') headers[key] = value;
  }
  let body: Buffer | undefined;
  if (typeof response.body === 'string') body = Buffer.from(response.body);
  else if (response.body instanceof Uint8Array)
    body = Buffer.from(response.body);
  if (
    body &&
    headers['Content-Length'] === undefined &&
    headers['content-length'] === undefined
  ) {
    headers['Content-Length'] = String(body.byteLength);
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !body) {
    res.end();
    return;
  }
  res.end(body);
}

function attach(hosted: HostedServer): void {
  hosted.server.on('request', (req, res) => {
    void (async () => {
      try {
        const body = await readBody(req);
        const response = await dispatch(hosted, {
          method: req.method ?? 'GET',
          url: req.url ?? '/',
          headers: headersOf(req),
          ...(body ? { body } : {}),
        });
        if (!res.headersSent) writeResponse(req, res, response);
      } catch (error) {
        if (res.headersSent) return;
        const tooLarge =
          error instanceof Error && error.message === 'Request body too large';
        res.writeHead(tooLarge ? 413 : 500, {
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end(error instanceof Error ? error.message : 'Internal error');
      }
    })();
  });
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening);
      server.close();
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, '0.0.0.0');
  });
}

async function startHosted(
  owner: WebContents,
  preferredPort: number,
): Promise<{ id: string; port: number; addresses: string[] }> {
  let lastError: unknown;
  for (let offset = 0; offset < PORT_ATTEMPTS; offset += 1) {
    const port = preferredPort + offset;
    const server = createServer();
    try {
      await listen(server, port);
    } catch (error) {
      lastError = error;
      continue;
    }
    const hosted: HostedServer = {
      id: `lan-${nextServerId++}`,
      owner,
      server,
      port,
    };
    servers.set(hosted.id, hosted);
    attach(hosted);
    server.on('error', error => {
      console.warn('[host] LAN server error:', error);
    });
    return { id: hosted.id, port, addresses: listLanAddresses() };
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to bind LAN server port');
}

function watchOwner(owner: WebContents): void {
  const stopAll = () => {
    for (const hosted of [...servers.values()]) {
      if (hosted.owner === owner) void stopHosted(hosted.id);
    }
  };
  owner.once('destroyed', stopAll);
  // 页面重新加载后插件的处理函数已不存在
  owner.on('did-start-navigation', details => {
    if (details.isMainFrame && !details.isSameDocument) stopAll();
  });
}

export async function stopAllLanServers(): Promise<void> {
  await Promise.all([...servers.keys()].map(id => stopHosted(id)));
}

export function registerLanServerHandlers(): void {
  const watched = new WeakSet<WebContents>();

  ipcMain.handle(
    LAN_SERVER_CHANNELS.start,
    async (event, options?: { preferredPort?: number }) => {
      const preferred =
        typeof options?.preferredPort === 'number' &&
        Number.isInteger(options.preferredPort) &&
        options.preferredPort > 0 &&
        options.preferredPort < 65535 - PORT_ATTEMPTS
          ? options.preferredPort
          : 0;
      if (!watched.has(event.sender)) {
        watched.add(event.sender);
        watchOwner(event.sender);
      }
      try {
        const started = await startHosted(
          event.sender,
          preferred === 0 ? randomPort() : preferred,
        );
        return { ok: true as const, ...started };
      } catch (error) {
        return {
          ok: false as const,
          error: error instanceof Error ? error.message : 'start failed',
        };
      }
    },
  );

  ipcMain.handle(LAN_SERVER_CHANNELS.stop, async (event, id: unknown) => {
    if (typeof id !== 'string') return;
    const hosted = servers.get(id);
    if (hosted && hosted.owner !== event.sender) return;
    await stopHosted(id);
  });

  ipcMain.on(
    LAN_SERVER_CHANNELS.response,
    (
      event,
      payload: { requestId?: unknown; response?: LanServerIpcResponse },
    ) => {
      if (typeof payload?.requestId !== 'string') return;
      const item = pending.get(payload.requestId);
      if (!item) return;
      const hosted = servers.get(item.serverId);
      if (hosted && hosted.owner !== event.sender) return;
      clearTimeout(item.timer);
      pending.delete(payload.requestId);
      item.resolve(
        payload.response && typeof payload.response === 'object'
          ? payload.response
          : { status: 500, body: 'Invalid plugin response' },
      );
    },
  );
}

function randomPort(): number {
  return 49152 + Math.floor(Math.random() * (65535 - PORT_ATTEMPTS - 49152));
}
