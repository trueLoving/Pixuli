/** @vitest-environment jsdom */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { render } from '@testing-library/react';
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
  const views: { id: string; labelKey: string; icon?: unknown }[] = [];
  const ui = createEmptyPluginUiHost();
  ui.registerActivityView = contribution => {
    views.push({
      id: String(contribution.id),
      labelKey: String(contribution.labelKey),
      icon: contribution.icon,
    });
  };
  ui.unregisterActivityView = id => {
    const before = views.length;
    const next = views.filter(view => view.id !== id);
    views.splice(0, views.length, ...next);
    return next.length !== before;
  };
  const runtime = createPluginRuntime({
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui,
    platform,
  });
  return { runtime, views };
}

describe('@pixuli/ext-reader', () => {
  it('disk manifest is an installable desktop and mobile feature', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(pluginDir, 'manifest.json'), 'utf8'),
    );
    const manifest = parseDiskPluginManifest(raw);
    expect(manifest).toMatchObject({
      id: 'ext.reader',
      main: 'main.mjs',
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
    await expect(web.runtime.load('ext.reader')).resolves.toMatchObject({
      id: 'ext.reader',
      ok: false,
    });
    expect(web.views).toEqual([]);

    const desk = runtimeFor('desktop');
    desk.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(desk.runtime.load('ext.reader')).resolves.toEqual({
      id: 'ext.reader',
      ok: true,
    });
    expect(desk.views).toEqual([
      expect.objectContaining({
        id: 'ext.reader',
        labelKey: 'plugin.ext.reader.title',
      }),
    ]);
    const { container } = render(desk.views[0]?.icon as never);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(fs.readFileSync(mainPath, 'utf8')).not.toContain('lucide-react');

    await desk.runtime.unload('ext.reader');
    expect(desk.views).toEqual([]);
    expect(document.querySelectorAll('style[data-ext-reader-css]').length).toBe(
      0,
    );

    await expect(desk.runtime.load('ext.reader')).resolves.toEqual({
      id: 'ext.reader',
      ok: true,
    });
    expect(
      document.querySelectorAll('style[data-ext-reader-css]').length,
    ).toBeGreaterThan(0);
    await desk.runtime.unload('ext.reader');
  }, 60_000);
});
