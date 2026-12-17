import { describe, expect, it, vi } from 'vitest';
import { createKindPluginRegistry } from '../../kinds';
import { createStoragePluginRegistry } from '../../plugins';
import { MemoryPluginStateStore } from '../memoryStateStore';
import { createPluginRuntime } from '../runtime';
import {
  isWorkspaceScopedPlugin,
  type RuntimePlugin,
  type RuntimePluginManifest,
} from '../types';
import { createEmptyPluginUiHost } from '../uiHost';

function api() {
  return {
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui: createEmptyPluginUiHost(),
  };
}

function makePlugin(
  partial: Partial<RuntimePluginManifest> & Pick<RuntimePluginManifest, 'id'>,
  hooks?: {
    onload?: RuntimePlugin['onload'];
    onunload?: RuntimePlugin['onunload'];
  },
): RuntimePlugin {
  const manifest: RuntimePluginManifest = {
    name: partial.name ?? partial.id,
    version: partial.version ?? '1.0.0',
    origin: 'builtin',
    capabilities: partial.capabilities ?? ['storage'],
    ...partial,
  };
  return {
    manifest,
    onload: hooks?.onload ?? (async () => undefined),
    onunload: hooks?.onunload,
  };
}

describe('PluginRuntime', () => {
  it('loads enabled builtins on start and supports unload / setEnabled', async () => {
    const storage = createStoragePluginRegistry();
    const kinds = createKindPluginRegistry();
    const runtime = createPluginRuntime({
      storage,
      kinds,
      ui: createEmptyPluginUiHost(),
    });

    const onloadA = vi.fn(async apiArg => {
      apiArg.storage.register(
        {
          id: 'a',
          name: 'A',
          version: '1',
          capabilities: {
            list: true,
            upload: true,
            delete: true,
            updateMetadata: true,
          },
        },
        () => ({}) as never,
      );
    });
    const onunloadA = vi.fn(async () => {
      storage.unregister('a');
    });

    runtime.registerBuiltin(() =>
      makePlugin(
        { id: 'a', capabilities: ['storage'], tier: 'optional' },
        {
          onload: onloadA,
          onunload: onunloadA,
        },
      ),
    );
    runtime.registerBuiltin(() =>
      makePlugin({ id: 'b', capabilities: ['kind'] }),
    );

    const results = await runtime.start();
    expect(results.every(r => r.ok)).toBe(true);
    // optional 不在 start 装载，由工作区 / setEnabled 显式加载
    expect(runtime.getLoadedIds()).toEqual(['b']);
    expect(onloadA).not.toHaveBeenCalled();

    await runtime.setEnabled('a', true);
    expect(onloadA).toHaveBeenCalledTimes(1);
    expect(storage.getManifest('a')?.id).toBe('a');

    await runtime.setEnabled('a', false);
    expect(onunloadA).toHaveBeenCalled();
    expect(runtime.getLoadedIds()).toEqual(['b']);
    expect(storage.getManifest('a')).toBeUndefined();
    expect(runtime.listStates().find(s => s.id === 'a')?.enabled).toBe(false);

    await runtime.setEnabled('a', true);
    expect(onloadA).toHaveBeenCalledTimes(2);
    expect(storage.getManifest('a')?.id).toBe('a');
  });

  it('registerExternal forces origin external and supports enable cycle', async () => {
    const kinds = createKindPluginRegistry();
    const ui = createEmptyPluginUiHost();
    const runtime = createPluginRuntime({
      storage: createStoragePluginRegistry(),
      kinds,
      ui,
    });

    const onload = vi.fn(apiArg => {
      apiArg.kinds.register(
        {
          id: 'ext.sample',
          name: 'Sample',
          version: '0.1.0',
          match: () => false,
        },
        () => ({}) as never,
      );
      apiArg.ui.registerPreview({
        id: 'ext.sample',
        match: () => false,
        component: {},
      });
    });
    const onunload = vi.fn(() => {
      kinds.unregister('ext.sample');
      ui.unregisterPreview('ext.sample');
    });

    runtime.registerExternal(() =>
      makePlugin(
        {
          id: 'ext.sample',
          origin: 'builtin',
          capabilities: ['kind'],
        },
        { onload, onunload },
      ),
    );

    const results = await runtime.start();
    expect(results[0]?.ok).toBe(true);
    const state = runtime.listStates().find(s => s.id === 'ext.sample');
    expect(state?.origin).toBe('external');
    expect(state?.enabled).toBe(false);
    expect(onload).not.toHaveBeenCalled();

    await runtime.setEnabled('ext.sample', true);
    expect(onload).toHaveBeenCalledTimes(1);

    await runtime.setEnabled('ext.sample', false);
    expect(onunload).toHaveBeenCalled();
    expect(runtime.getLoadedIds()).toEqual([]);

    await runtime.setEnabled('ext.sample', true);
    expect(onload).toHaveBeenCalledTimes(2);
  });

  it('keeps core plugins on: ignores stored off state and rejects disable', async () => {
    const store = new MemoryPluginStateStore();
    store.set({ id: 'core', enabled: false, origin: 'builtin', version: '1' });
    const onload = vi.fn();
    const runtime = createPluginRuntime(api(), store);
    runtime.registerBuiltin(() =>
      makePlugin({ id: 'core', defaultEnabled: false }, { onload }),
    );

    await runtime.start();
    expect(onload).toHaveBeenCalledOnce();
    expect(runtime.listStates().find(s => s.id === 'core')?.enabled).toBe(true);
    await expect(runtime.setEnabled('core', false)).rejects.toThrow(
      /Cannot disable core plugin/,
    );
    expect(runtime.getLoadedIds()).toEqual(['core']);
  });

  it('third-party plugins start disabled even if the manifest asks for on', async () => {
    const onload = vi.fn();
    const runtime = createPluginRuntime(api());
    runtime.registerExternal(() =>
      makePlugin({ id: 'ext.on', defaultEnabled: true }, { onload }),
    );
    await runtime.start();
    expect(onload).not.toHaveBeenCalled();
    expect(runtime.listStates().find(s => s.id === 'ext.on')?.enabled).toBe(
      false,
    );
  });

  it('throws when registering duplicate external id', () => {
    const runtime = createPluginRuntime(api());
    runtime.registerExternal(() => makePlugin({ id: 'dup' }));
    expect(() =>
      runtime.registerExternal(() => makePlugin({ id: 'dup' })),
    ).toThrow(/External plugin already registered/);
  });

  it('unregisterExternal unloads, removes state, and rejects builtin', async () => {
    const kinds = createKindPluginRegistry();
    const store = new MemoryPluginStateStore();
    const runtime = createPluginRuntime(
      {
        storage: createStoragePluginRegistry(),
        kinds,
        ui: createEmptyPluginUiHost(),
      },
      store,
    );

    const onunload = vi.fn(() => {
      kinds.unregister('ext.gone');
    });
    runtime.registerExternal(() =>
      makePlugin(
        {
          id: 'ext.gone',
          capabilities: ['kind'],
        },
        {
          onload(apiArg) {
            apiArg.kinds.register(
              {
                id: 'ext.gone',
                name: 'Gone',
                version: '0.1.0',
                match: () => false,
              },
              () => ({}) as never,
            );
          },
          onunload,
        },
      ),
    );
    runtime.registerBuiltin(() => makePlugin({ id: 'builtin.keep' }));

    await runtime.start();
    await runtime.setEnabled('ext.gone', true);
    expect(runtime.getLoadedIds()).toContain('ext.gone');

    await runtime.unregisterExternal('ext.gone');
    expect(onunload).toHaveBeenCalled();
    expect(runtime.getManifest('ext.gone')).toBeUndefined();
    expect(runtime.listStates().some(s => s.id === 'ext.gone')).toBe(false);
    expect(store.get('ext.gone')).toBeUndefined();
    expect(runtime.getLoadedIds()).not.toContain('ext.gone');

    // 可再次注册同 id
    runtime.registerExternal(() => makePlugin({ id: 'ext.gone' }));
    expect(runtime.getManifest('ext.gone')?.origin).toBe('external');

    await expect(runtime.unregisterExternal('builtin.keep')).rejects.toThrow(
      /Cannot unregister builtin/,
    );
  });

  it('getManifest returns registered manifest', () => {
    const runtime = createPluginRuntime(api());
    runtime.registerBuiltin(() =>
      makePlugin({
        id: 'named',
        name: 'Named Plugin',
        version: '1.2.3',
        capabilities: ['kind'],
      }),
    );
    expect(runtime.getManifest('named')?.name).toBe('Named Plugin');
    expect(runtime.getManifest('missing')).toBeUndefined();
  });

  it('honors defaultEnabled false and seedEnabled before start', async () => {
    const runtime = createPluginRuntime(api());
    const onload = vi.fn();
    runtime.registerBuiltin(() =>
      makePlugin(
        {
          id: 'opt',
          tier: 'optional',
          defaultEnabled: false,
          capabilities: ['feature'],
        },
        { onload },
      ),
    );
    expect(runtime.listStates().find(s => s.id === 'opt')?.enabled).toBe(false);
    await runtime.start();
    expect(onload).not.toHaveBeenCalled();

    runtime.seedEnabled('opt', true);
    await runtime.setEnabled('opt', true);
    expect(onload).toHaveBeenCalled();
  });

  it('skips workspace-scoped optional plugins on start even if store enabled', async () => {
    const store = new MemoryPluginStateStore();
    for (const id of ['feature.lan', 'gitee-like'] as const) {
      store.set({
        id,
        enabled: true,
        origin: 'builtin',
        version: '1.0.0',
      });
    }
    const onloadLan = vi.fn();
    const onloadGitee = vi.fn();
    const runtime = createPluginRuntime(api(), store);
    runtime.registerBuiltin(() =>
      makePlugin(
        {
          id: 'feature.lan',
          tier: 'optional',
          defaultEnabled: false,
          capabilities: ['feature'],
        },
        { onload: onloadLan },
      ),
    );
    runtime.registerBuiltin(() =>
      makePlugin(
        {
          id: 'gitee-like',
          tier: 'optional',
          defaultEnabled: false,
          capabilities: ['storage'],
        },
        { onload: onloadGitee },
      ),
    );
    expect(isWorkspaceScopedPlugin(runtime.getManifest('feature.lan')!)).toBe(
      true,
    );
    expect(isWorkspaceScopedPlugin(runtime.getManifest('gitee-like')!)).toBe(
      true,
    );
    await runtime.start();
    expect(onloadLan).not.toHaveBeenCalled();
    expect(onloadGitee).not.toHaveBeenCalled();
    expect(runtime.getLoadedIds()).not.toContain('feature.lan');
    expect(runtime.getLoadedIds()).not.toContain('gitee-like');
  });

  it('skips load when manifest.platforms excludes current platform', async () => {
    const onload = vi.fn();
    const runtime = createPluginRuntime({
      ...api(),
      platform: 'web',
    });
    runtime.registerBuiltin(() =>
      makePlugin(
        {
          id: 'desk-only',
          capabilities: ['feature'],
          platforms: ['desktop', 'mobile'],
        },
        { onload },
      ),
    );
    await runtime.start();
    expect(onload).not.toHaveBeenCalled();
    expect(runtime.getLoadedIds()).not.toContain('desk-only');

    await expect(runtime.setEnabled('desk-only', true)).rejects.toThrow(
      /not available on platform/,
    );
  });

  it('loads when platforms omitted (all platforms)', async () => {
    const onload = vi.fn();
    const runtime = createPluginRuntime({
      ...api(),
      platform: 'web',
    });
    runtime.registerBuiltin(() =>
      makePlugin({ id: 'everywhere', capabilities: ['feature'] }, { onload }),
    );
    await runtime.start();
    expect(onload).toHaveBeenCalled();
    expect(runtime.getLoadedIds()).toContain('everywhere');
  });

  it('exposes events and host on api', () => {
    const runtime = createPluginRuntime(api());
    const seen: unknown[] = [];
    runtime.api.events.on('assets:mutated', payload => {
      seen.push(payload);
    });
    runtime.api.events.emit('assets:mutated', { count: 1 });
    expect(seen).toEqual([{ count: 1 }]);

    runtime.api.host.registerService({
      id: 'demo',
      start() {},
      stop() {},
    });
    expect(runtime.api.host.listServiceIds()).toEqual(['demo']);
  });

  it('setEnabled throws for unknown id', async () => {
    const runtime = createPluginRuntime(api());
    await expect(runtime.setEnabled('missing', false)).rejects.toThrow(
      /Unknown plugin/,
    );
  });

  it('isolates onload failures', async () => {
    const runtime = createPluginRuntime(api());

    runtime.registerBuiltin(() =>
      makePlugin(
        { id: 'bad' },
        {
          onload: async () => {
            throw new Error('boom');
          },
        },
      ),
    );
    runtime.registerBuiltin(() => makePlugin({ id: 'good' }));

    const results = await runtime.start();
    expect(results.find(r => r.id === 'bad')).toEqual({
      id: 'bad',
      ok: false,
      error: 'boom',
    });
    expect(results.find(r => r.id === 'good')?.ok).toBe(true);
    expect(runtime.getLoadedIds()).toEqual(['good']);
  });

  it('startSync loads sync onloads in the same tick', () => {
    const storage = createStoragePluginRegistry();
    const runtime = createPluginRuntime({
      storage,
      kinds: createKindPluginRegistry(),
      ui: createEmptyPluginUiHost(),
    });
    runtime.registerBuiltin(() =>
      makePlugin(
        { id: 'sync' },
        {
          onload(apiArg) {
            apiArg.storage.register(
              {
                id: 'sync',
                name: 'Sync',
                version: '1',
                capabilities: {
                  list: true,
                  upload: true,
                  delete: true,
                  updateMetadata: true,
                },
              },
              () => ({}) as never,
            );
          },
        },
      ),
    );
    const results = runtime.startSync();
    expect(results[0]?.ok).toBe(true);
    expect(storage.getManifest('sync')?.id).toBe('sync');
  });

  it('skips disabled plugins from store on start', async () => {
    const store = new MemoryPluginStateStore();
    store.set({
      id: 'off',
      enabled: false,
      origin: 'builtin',
      version: '1.0.0',
    });
    const onload = vi.fn();
    const runtime = createPluginRuntime(api(), store);
    runtime.registerBuiltin(() =>
      makePlugin({ id: 'off', tier: 'optional' }, { onload }),
    );

    await runtime.start();
    expect(onload).not.toHaveBeenCalled();
    expect(runtime.getLoadedIds()).toEqual([]);
  });
});
