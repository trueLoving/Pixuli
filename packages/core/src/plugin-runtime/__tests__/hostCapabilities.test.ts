import { describe, expect, it, vi } from 'vitest';
import {
  createPluginHostApi,
  scopePluginHostApi,
  type LanServerCapability,
  type LanServerHandle,
} from '../host';

function fakeCapability() {
  const stops: Array<ReturnType<typeof vi.fn>> = [];
  const capability: LanServerCapability = {
    async start() {
      const stop = vi.fn(async () => undefined);
      stops.push(stop);
      const handle: LanServerHandle = {
        port: 17890,
        addresses: ['192.168.1.2'],
        stop,
      };
      return handle;
    },
  };
  return { capability, stops };
}

const request = { handle: () => ({ status: 200 }) };

describe('host capabilities', () => {
  it('reports unsupported when the host provides no LAN server', () => {
    const host = createPluginHostApi();
    expect(host.capabilities.has('lanServer')).toBe(false);
    expect(host.capabilities.lanServer).toBeUndefined();
  });

  it('exposes a provided LAN server capability', () => {
    const { capability } = fakeCapability();
    const host = createPluginHostApi({ lanServer: capability });
    expect(host.capabilities.has('lanServer')).toBe(true);
    expect(host.capabilities.lanServer).toBe(capability);
  });

  it('hides the LAN server from plugins that are not allowed to use it', () => {
    const { capability } = fakeCapability();
    const scoped = scopePluginHostApi(
      createPluginHostApi({ lanServer: capability }),
      'ext.demo',
      { allowLanServer: false },
    );
    expect(scoped.capabilities.has('lanServer')).toBe(false);
    expect(scoped.capabilities.lanServer).toBeUndefined();
  });

  it('stops servers started by a plugin when its resources are released', async () => {
    const { capability, stops } = fakeCapability();
    const scoped = scopePluginHostApi(
      createPluginHostApi({ lanServer: capability }),
      'feature.lan-share',
      { allowLanServer: true },
    );
    const first = await scoped.capabilities.lanServer!.start(request);
    await scoped.capabilities.lanServer!.start(request);
    await first.stop();
    expect(stops[0]).toHaveBeenCalledTimes(1);

    await scoped.stopOwnedLanServers();
    expect(stops[0]).toHaveBeenCalledTimes(1);
    expect(stops[1]).toHaveBeenCalledTimes(1);
  });
});
