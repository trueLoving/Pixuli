import { describe, expect, it, vi } from 'vitest';
import { createKindPluginRegistry } from '../../kinds';
import { createStoragePluginRegistry } from '../../plugins';
import { composeRuntimePlugins } from '../compose';
import { createPluginRuntime } from '../runtime';
import type { RuntimePlugin } from '../types';
import { createEmptyPluginUiHost } from '../uiHost';

function part(
  id: string,
  log: string[],
  capabilities: RuntimePlugin['manifest']['capabilities'] = ['kind'],
): () => RuntimePlugin {
  return () => ({
    manifest: {
      id,
      name: id,
      version: '1',
      origin: 'builtin',
      capabilities,
    },
    onload: () => {
      log.push(`load:${id}`);
    },
    onunload: () => {
      log.push(`unload:${id}`);
    },
  });
}

function runtime() {
  return createPluginRuntime({
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui: createEmptyPluginUiHost(),
  });
}

describe('composeRuntimePlugins', () => {
  it('loads parts in order within startSync and exposes one plugin', () => {
    const log: string[] = [];
    const rt = runtime();
    rt.registerBuiltin(
      composeRuntimePlugins(
        { id: 'core.files', name: 'Files', version: '1', origin: 'builtin' },
        [part('kind.a', log), part('kind.b', log, ['kind', 'feature'])],
      ),
    );

    const results = rt.startSync();
    expect(results).toEqual([{ id: 'core.files', ok: true }]);
    expect(log).toEqual(['load:kind.a', 'load:kind.b']);
    expect(rt.getLoadedIds()).toEqual(['core.files']);
    expect(rt.getManifest('core.files')?.capabilities).toEqual([
      'kind',
      'feature',
    ]);
  });

  it('unloads parts in reverse order', async () => {
    const log: string[] = [];
    const plugin = composeRuntimePlugins(
      { id: 'core.files', name: 'Files', version: '1', origin: 'builtin' },
      [part('kind.a', log), part('kind.b', log)],
    )();
    const rt = runtime();
    plugin.onload(rt.api);
    await plugin.onunload?.();
    expect(log).toEqual([
      'load:kind.a',
      'load:kind.b',
      'unload:kind.b',
      'unload:kind.a',
    ]);
  });

  it('rolls back loaded parts when a later part throws', async () => {
    const log: string[] = [];
    const failing = vi.fn(() => {
      throw new Error('boom');
    });
    const plugin = composeRuntimePlugins(
      { id: 'core.files', name: 'Files', version: '1', origin: 'builtin' },
      [
        part('kind.a', log),
        () => ({
          manifest: {
            id: 'kind.bad',
            name: 'bad',
            version: '1',
            origin: 'builtin',
            capabilities: ['kind'],
          },
          onload: failing,
        }),
      ],
    )();
    expect(() => plugin.onload(runtime().api)).toThrow('boom');
    await Promise.resolve();
    expect(log).toEqual(['load:kind.a', 'unload:kind.a']);
  });
});
