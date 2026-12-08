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
import {
  isNotePath,
  noteFilePath,
  sanitizeNoteTitle,
} from '../plugin/main.mjs';

const pluginDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../plugin',
);

function runtimeFor(platform: 'web' | 'desktop' | 'mobile') {
  const views: { id: string; labelKey: string }[] = [];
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
  const runtime = createPluginRuntime({
    storage: createStoragePluginRegistry(),
    kinds: createKindPluginRegistry(),
    ui,
    platform,
  });
  return { runtime, views };
}

describe('@pixuli/ext-notes', () => {
  it('disk manifest is an installable desktop and mobile feature', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(pluginDir, 'manifest.json'), 'utf8'),
    );
    const manifest = parseDiskPluginManifest(raw);
    expect(manifest).toMatchObject({
      id: 'ext.notes',
      main: 'main.mjs',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
    });
  });

  it('builds note paths inside notes/', () => {
    expect(sanitizeNoteTitle(' a/b ')).toBe('a b');
    expect(noteFilePath('日记', [])).toBe('notes/日记.md');
    expect(noteFilePath('日记', ['notes/日记.md'])).toBe('notes/日记-2.md');
    expect(isNotePath('notes/日记.md')).toBe(true);
    expect(isNotePath('readme.md')).toBe(false);
    expect(isNotePath('notes/.pixuli-keep')).toBe(false);
  });

  it('registers an activity view on desktop and stays unloaded on web', async () => {
    const mod = await import(
      /* @vite-ignore */ pathToFileURL(path.join(pluginDir, 'main.mjs')).href
    );

    const web = runtimeFor('web');
    web.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(web.runtime.load('ext.notes')).resolves.toMatchObject({
      id: 'ext.notes',
      ok: false,
    });
    expect(web.views).toEqual([]);

    const desk = runtimeFor('desktop');
    desk.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(desk.runtime.load('ext.notes')).resolves.toEqual({
      id: 'ext.notes',
      ok: true,
    });
    expect(desk.views).toEqual([
      { id: 'ext.notes', labelKey: 'plugin.ext.notes.title' },
    ]);
    expect(desk.runtime.getManifest('ext.notes')?.platforms).toEqual([
      'desktop',
      'mobile',
    ]);

    await desk.runtime.unload('ext.notes');
    expect(desk.views).toEqual([]);
  });
});
