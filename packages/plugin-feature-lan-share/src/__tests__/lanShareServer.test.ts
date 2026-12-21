import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  type LanServerCapability,
  type LanServerRequest,
  type LanServerRequestHandler,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { MemoryWorkspaceAdapter } from '@pixuli/core/vault';
import { createLanShareController } from '../lanShareServer';

async function setup() {
  const adapter = new MemoryWorkspaceAdapter();
  await adapter.pickRoot();
  const encode = (value: unknown) =>
    new TextEncoder().encode(JSON.stringify(value));
  await adapter.writeFile(
    '.pixuli/index.json',
    encode({
      entries: [
        { relativePath: 'photos/a.txt', name: 'a.txt' },
        { relativePath: 'old.txt', name: 'old.txt', deletedAt: '2026-01-01' },
      ],
    }),
  );
  await adapter.writeFile(
    '.pixuli/folders.json',
    encode({ folders: ['photos'] }),
  );
  await adapter.writeFile('photos/a.txt', new TextEncoder().encode('hello'));

  const base = createEmptyPluginAppApi('desktop');
  const app: PluginAppApi = {
    ...base,
    getWorkspaceSnapshot: () => ({
      ...base.getWorkspaceSnapshot(),
      workspaceRootPath: '/vault',
    }),
    getVault: () =>
      ({ adapter }) as unknown as ReturnType<PluginAppApi['getVault']>,
  };

  let handler: LanServerRequestHandler | null = null;
  let stopped = false;
  const capability: LanServerCapability = {
    async start(options) {
      handler = options.handle;
      return {
        port: options.preferredPort ?? 17890,
        addresses: ['192.168.0.8'],
        async stop() {
          stopped = true;
        },
      };
    },
  };
  const controller = createLanShareController(app, capability);
  const call = (request: Partial<LanServerRequest> & { url: string }) =>
    handler!({ method: 'GET', headers: {}, ...request });
  return { controller, call, isStopped: () => stopped };
}

function text(body: unknown): string {
  return typeof body === 'string'
    ? body
    : new TextDecoder().decode(body as Uint8Array);
}

describe('lan share server in plugin', () => {
  it('starts through the host capability and builds share urls', async () => {
    const { controller } = await setup();
    const result = await controller.start();
    expect(result.ok).toBe(true);
    expect(result.status.running).toBe(true);
    expect(result.status.port).toBe(17890);
    expect(result.status.urls[0]).toContain('http://192.168.0.8:17890/');
    expect(result.status.urls[0]).toContain(result.status.token!);
  });

  it('serves health without a token and rejects other requests without it', async () => {
    const { controller, call } = await setup();
    await controller.start();
    const health = await call({ url: '/api/health' });
    expect(health.status).toBe(200);
    const denied = await call({ url: '/api/list?path=' });
    expect(denied.status).toBe(401);
  });

  it('lists indexed files and serves file contents', async () => {
    const { controller, call } = await setup();
    const { status } = await controller.start();
    const token = status.token!;

    const list = await call({
      url: `/api/list?path=photos&token=${token}`,
    });
    expect(list.status).toBe(200);
    expect(text(list.body)).toContain('a.txt');

    const file = await call({
      url: `/file?path=photos/a.txt&token=${token}`,
    });
    expect(file.status).toBe(200);
    expect(text(file.body)).toBe('hello');

    const hidden = await call({
      url: `/file?path=.pixuli/index.json&token=${token}`,
    });
    expect(hidden.status).toBe(400);

    const traversal = await call({
      url: `/file?path=../secret&token=${token}`,
    });
    expect(traversal.status).toBe(400);
  });

  it('exports selected files as a zip and stops the host server', async () => {
    const { controller, call, isStopped } = await setup();
    const { status } = await controller.start();
    const response = await call({
      method: 'POST',
      url: `/api/export?token=${status.token}`,
      body: new TextEncoder().encode(
        JSON.stringify({ paths: ['photos/a.txt'] }),
      ),
    });
    expect(response.status).toBe(200);
    expect(response.headers?.['Content-Type']).toBe('application/zip');
    expect(response.headers?.['X-Pixuli-Import-Ticket']).toBeTruthy();

    await controller.stop();
    expect(isStopped()).toBe(true);
    expect(controller.getStatus().running).toBe(false);
  });

  it('invalidates the previous token after rotation', async () => {
    const { controller, call } = await setup();
    const first = (await controller.start()).status.token!;
    await controller.rotateToken();
    const response = await call({ url: `/api/list?path=&token=${first}` });
    expect(response.status).toBe(401);
  });
});
