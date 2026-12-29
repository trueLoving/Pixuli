/** @vitest-environment jsdom */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginUiHost,
  createPluginRuntime,
  parseDiskPluginManifest,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';

const pluginDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../plugin',
);

function runtimeFor(platform: 'web' | 'desktop' | 'mobile') {
  const views: { id: string; labelKey: string }[] = [];
  const settings: { id: string; labelKey: string }[] = [];
  const ui = createEmptyPluginUiHost();
  ui.registerActivityView = contribution => {
    views.push({
      id: String(contribution.id),
      labelKey: String(contribution.labelKey),
    });
  };
  ui.unregisterActivityView = id => {
    const before = views.length;
    const next = views.filter(view => view.id !== id);
    views.splice(0, views.length, ...next);
    return next.length !== before;
  };
  ui.registerSettingsSection = contribution => {
    settings.push({
      id: String(contribution.id),
      labelKey: String(contribution.labelKey),
    });
  };
  ui.unregisterSettingsSection = id => {
    const before = settings.length;
    const next = settings.filter(section => section.id !== id);
    settings.splice(0, settings.length, ...next);
    return next.length !== before;
  };
  const runtime = createPluginRuntime({
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui,
    platform,
  });
  return { runtime, views, settings };
}

describe('@pixuli/ext-graph', () => {
  it('disk manifest is an installable desktop and mobile feature', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(pluginDir, 'manifest.json'), 'utf8'),
    );
    const manifest = parseDiskPluginManifest(raw);
    expect(manifest).toMatchObject({
      id: 'ext.graph',
      main: 'main.mjs',
      version: '0.2.0',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
    });
  });

  it('registers an activity view on desktop and stays unloaded on web', async () => {
    const mainPath = path.join(pluginDir, 'main.mjs');
    expect(fs.existsSync(mainPath)).toBe(true);
    const React = await import('react');
    (globalThis as typeof globalThis & { PixuliReact?: unknown }).PixuliReact =
      React.default ?? React;

    const mod = await import(/* @vite-ignore */ pathToFileURL(mainPath).href);

    const web = runtimeFor('web');
    web.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(web.runtime.load('ext.graph')).resolves.toMatchObject({
      id: 'ext.graph',
      ok: false,
    });
    expect(web.views).toEqual([]);
    expect(web.settings).toEqual([]);

    const desk = runtimeFor('desktop');
    desk.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(desk.runtime.load('ext.graph')).resolves.toEqual({
      id: 'ext.graph',
      ok: true,
    });
    expect(desk.views).toEqual([
      { id: 'ext.graph', labelKey: 'plugin.ext.graph.title' },
    ]);
    expect(desk.settings).toEqual([
      { id: 'ext.graph', labelKey: 'plugin.ext.graph.title' },
    ]);

    await desk.runtime.unload('ext.graph');
    expect(desk.views).toEqual([]);
    expect(desk.settings).toEqual([]);
    expect(document.querySelectorAll('style[data-ext-graph-css]').length).toBe(
      0,
    );

    await expect(desk.runtime.load('ext.graph')).resolves.toEqual({
      id: 'ext.graph',
      ok: true,
    });
    expect(
      document.querySelectorAll('style[data-ext-graph-css]').length,
    ).toBeGreaterThan(0);
    await desk.runtime.unload('ext.graph');
  }, 60_000);
});
