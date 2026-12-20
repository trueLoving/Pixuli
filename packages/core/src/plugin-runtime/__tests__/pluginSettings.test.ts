import { describe, expect, it } from 'vitest';
import { createKindPluginRegistry } from '../../kinds';
import { createStoragePluginRegistry } from '../../plugins';
import { createPluginRuntime } from '../runtime';
import { createMemoryPluginSettingsHost } from '../settings';
import type { PluginApi, RuntimePlugin } from '../types';
import { createEmptyPluginUiHost } from '../uiHost';

function plugin(
  id: string,
  settings: NonNullable<RuntimePlugin['manifest']['contributes']>['settings'],
  onload: (api: PluginApi) => void | Promise<void> = () => undefined,
): () => RuntimePlugin {
  return () => ({
    manifest: {
      id,
      name: id,
      version: '1.0.0',
      origin: 'builtin',
      capabilities: ['feature'],
      contributes: { settings },
    },
    onload,
  });
}

function runtime(settings = createMemoryPluginSettingsHost()) {
  return createPluginRuntime({
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui: createEmptyPluginUiHost(),
    settings,
  });
}

describe('plugin settings contract', () => {
  it('registers declared settings on load and hands the plugin a scoped api', async () => {
    const host = createMemoryPluginSettingsHost();
    const rt = runtime(host);
    let seen: PluginApi | null = null;
    rt.registerBuiltin(
      plugin(
        'ext.notes',
        [
          {
            key: 'ext.notes.root',
            type: 'string',
            default: '',
            scope: 'workspace',
          },
        ],
        api => {
          seen = api;
        },
      ),
    );
    await expect(rt.load('ext.notes')).resolves.toEqual({
      id: 'ext.notes',
      ok: true,
    });

    const api = seen as PluginApi | null;
    expect(api?.settings.get('ext.notes.root')).toBe('');
    expect(api?.settings.isSet('ext.notes.root')).toBe(false);

    await api?.settings.set('ext.notes.root', 'diary');
    expect(api?.settings.get('ext.notes.root')).toBe('diary');
    expect(api?.settings.isSet('ext.notes.root')).toBe(true);

    await api?.settings.set('ext.notes.root', undefined);
    expect(api?.settings.isSet('ext.notes.root')).toBe(false);

    await expect(api?.settings.set('ext.notes.root', 5)).rejects.toThrow(
      /Invalid value/,
    );
    expect(() => api?.settings.get('other.key')).toThrow(
      /outside the plugin namespace/,
    );
  });

  it('notifies subscribers when a value changes', async () => {
    const rt = runtime();
    let api: PluginApi | null = null;
    rt.registerBuiltin(
      plugin(
        'ext.notes',
        [
          {
            key: 'ext.notes.root',
            type: 'string',
            default: '',
            scope: 'workspace',
          },
        ],
        a => {
          api = a;
        },
      ),
    );
    await rt.load('ext.notes');
    let hits = 0;
    const off = (api as PluginApi | null)?.settings.subscribe(() => {
      hits += 1;
    });
    await (api as PluginApi | null)?.settings.set('ext.notes.root', 'a');
    off?.();
    await (api as PluginApi | null)?.settings.set('ext.notes.root', 'b');
    expect(hits).toBe(1);
  });

  it('drops the schema on unload and when onload fails', async () => {
    const host = createMemoryPluginSettingsHost();
    const rt = runtime(host);
    rt.registerBuiltin(
      plugin('a', [
        { key: 'a.x', type: 'boolean', default: true, scope: 'workspace' },
      ]),
    );
    rt.registerBuiltin(
      plugin(
        'b',
        [{ key: 'b.y', type: 'boolean', default: true, scope: 'workspace' }],
        () => {
          throw new Error('boom');
        },
      ),
    );

    await rt.load('a');
    expect(host.get('a.x')).toBe(true);
    await expect(rt.load('b')).resolves.toMatchObject({ id: 'b', ok: false });
    expect(() => host.get('b.y')).toThrow(/Unknown/);

    await rt.unload('a');
    expect(() => host.get('a.x')).toThrow(/Unknown/);
  });

  it('fails the load when a plugin declares keys outside its namespace', async () => {
    const rt = runtime();
    rt.registerBuiltin(
      plugin('a', [
        { key: 'b.x', type: 'boolean', default: true, scope: 'workspace' },
      ]),
    );
    const result = await rt.load('a');
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/must start with/);
  });

  it('routes application / machine scope writes away from the workspace layer', async () => {
    const rt = runtime();
    let api: PluginApi | null = null;
    rt.registerBuiltin(
      plugin(
        'a',
        [{ key: 'a.device', type: 'string', default: '', scope: 'machine' }],
        x => {
          api = x;
        },
      ),
    );
    await rt.load('a');
    await (api as PluginApi | null)?.settings.set('a.device', 'mac');
    expect((api as PluginApi | null)?.settings.get('a.device')).toBe('mac');
  });
});
