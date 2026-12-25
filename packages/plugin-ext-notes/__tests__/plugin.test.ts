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
import {
  assetDisplayName,
  buildFileTree,
  copyNotePath,
  defaultCreateFolder,
  fileDisplayName,
  foldersUnderNotesRoot,
  isNotePath,
  noteFileNameFromTitle,
  noteFilePath,
  normalizeRoot,
  parentDirOfPath,
  clampSidebarWidth,
  readStoredSidebarOpen,
  readStoredSidebarWidth,
  resolveCreateFolder,
  sanitizeNoteTitle,
  SIDEBAR_STORAGE_KEY,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_STORAGE_KEY,
  UI_PREFS_MAX_WORKSPACES,
  UI_PREFS_STORAGE_KEY,
  writeStoredSidebarOpen,
  writeStoredSidebarWidth,
} from '../src/helpers';
import { renderMermaidPreview } from '../src/mermaidPreview';

const pluginDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../plugin',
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

  it('remembers whether the file explorer is open per workspace (default open)', () => {
    localStorage.clear();
    expect(readStoredSidebarOpen('/a')).toBe(true);
    writeStoredSidebarOpen('/a', false);
    expect(readStoredSidebarOpen('/a')).toBe(false);
    expect(readStoredSidebarOpen('/b')).toBe(true);
    writeStoredSidebarOpen('/a', true);
    expect(readStoredSidebarOpen('/a')).toBe(true);
  });

  it('remembers file explorer width within bounds per workspace', () => {
    localStorage.clear();
    expect(readStoredSidebarWidth('/a')).toBe(SIDEBAR_WIDTH_DEFAULT);
    expect(clampSidebarWidth(100)).toBe(240);
    expect(clampSidebarWidth(9999)).toBe(520);
    writeStoredSidebarWidth('/a', 360);
    writeStoredSidebarWidth('/b', 9999);
    expect(readStoredSidebarWidth('/a')).toBe(360);
    expect(readStoredSidebarWidth('/b')).toBe(520);
    expect(readStoredSidebarWidth('/c')).toBe(SIDEBAR_WIDTH_DEFAULT);
  });

  it('stores sidebar prefs under plugin-prefixed keys, keeping both fields', () => {
    localStorage.clear();
    writeStoredSidebarOpen('/a', false);
    writeStoredSidebarWidth('/a', 300);
    expect(
      JSON.parse(localStorage.getItem(UI_PREFS_STORAGE_KEY) ?? '{}'),
    ).toEqual({
      '/a': { 'ext.notes.sidebar.open': false, 'ext.notes.sidebar.width': 300 },
    });
  });

  it('falls back to legacy global sidebar values and ignores writes without a workspace', () => {
    localStorage.clear();
    localStorage.setItem(SIDEBAR_STORAGE_KEY, 'hidden');
    localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, '400');
    expect(readStoredSidebarOpen('/a')).toBe(false);
    expect(readStoredSidebarWidth('/a')).toBe(400);
    expect(readStoredSidebarOpen(null)).toBe(false);
    writeStoredSidebarOpen(null, true);
    writeStoredSidebarWidth(null, 300);
    expect(localStorage.getItem(UI_PREFS_STORAGE_KEY)).toBeNull();
    // 该工作区一旦有自己的记录就不再受旧值影响
    writeStoredSidebarOpen('/a', true);
    expect(readStoredSidebarOpen('/a')).toBe(true);
    expect(readStoredSidebarWidth('/a')).toBe(400);
  });

  it('keeps only the most recent workspaces', () => {
    localStorage.clear();
    for (let i = 0; i < UI_PREFS_MAX_WORKSPACES + 5; i += 1) {
      writeStoredSidebarOpen(`/w${i}`, false);
    }
    const file = JSON.parse(localStorage.getItem(UI_PREFS_STORAGE_KEY) ?? '{}');
    expect(Object.keys(file)).toHaveLength(UI_PREFS_MAX_WORKSPACES);
    expect(file['/w0']).toBeUndefined();
    expect(file[`/w${UI_PREFS_MAX_WORKSPACES + 4}`]).toBeDefined();
  });

  it('builds note paths under a chosen root folder', () => {
    expect(normalizeRoot('../x')).toBe('');
    expect(normalizeRoot('/')).toBe('');
    expect(normalizeRoot('')).toBe('');
    expect(sanitizeNoteTitle(' a/b ')).toBe('a b');
    expect(noteFilePath('note', '日记', [])).toBe('note/日记.md');
    expect(noteFilePath('note', '日记', ['note/日记.md'])).toBe(
      'note/日记-2.md',
    );
    expect(noteFilePath('', '日记', [])).toBe('日记.md');
    expect(isNotePath('note', 'note/日记.md')).toBe(true);
    expect(isNotePath('note', 'readme.md')).toBe(false);
    expect(isNotePath('', 'readme.md')).toBe(true);
    expect(isNotePath('', 'note/日记.md')).toBe(true);
  });

  it('resolves create-target folders under the notes root', () => {
    expect(parentDirOfPath('notes/a.md')).toBe('notes');
    expect(parentDirOfPath('a.md')).toBe('');
    expect(
      foldersUnderNotesRoot('notes', ['notes', 'notes/diary', 'images']),
    ).toEqual(['notes', 'notes/diary']);
    expect(
      defaultCreateFolder({
        notesRoot: 'notes',
        preferredFolder: 'notes/diary',
        selectedPath: 'notes/other.md',
        folderPaths: ['notes', 'notes/diary'],
      }),
    ).toBe('notes/diary');
    expect(
      defaultCreateFolder({
        notesRoot: '',
        preferredFolder: null,
        selectedPath: 'diary/a.md',
        folderPaths: ['', 'diary', 'images'],
      }),
    ).toBe('diary');
    expect(resolveCreateFolder('notes', '  trip ')).toBe('notes/trip');
    expect(resolveCreateFolder('', 'inbox')).toBe('inbox');
    expect(copyNotePath('notes/日记.md', [], { copySuffix: '副本' })).toBe(
      'notes/日记-副本.md',
    );
    expect(
      copyNotePath('notes/日记.md', ['notes/日记-副本.md'], {
        copySuffix: '副本',
      }),
    ).toBe('notes/日记-副本-2.md');
    expect(
      copyNotePath('notes/a.md', [], {
        targetDir: 'inbox',
        copySuffix: 'copy',
      }),
    ).toBe('inbox/a-copy.md');
  });

  it('only previews mermaid fenced code blocks', () => {
    const apply = () => undefined;
    expect(renderMermaidPreview('js', 'console.log(1)', apply)).toBeNull();
    expect(renderMermaidPreview('mermaid', '   ', apply)).toBeNull();
    expect(
      renderMermaidPreview('mermaid', 'flowchart TD\n  A-->B', apply),
    ).toBeUndefined();
  });

  it('builds a file tree with vault entry display names', () => {
    expect(fileDisplayName('note/1796692354754-README.md')).toBe(
      '1796692354754-README.md',
    );
    expect(assetDisplayName('note/1796692354754-README.md', 'README.md')).toBe(
      'README.md',
    );
    expect(noteFileNameFromTitle('日记.md')).toBe('日记.md');
    expect(noteFileNameFromTitle('日记')).toBe('日记.md');
    const tree = buildFileTree(
      'note',
      ['note/1796692354754-README.md', 'note/sub/b.md'],
      ['note', 'note/sub'],
      {
        'note/1796692354754-README.md': 'README.md',
        'note/sub/b.md': 'b.md',
      },
    );
    expect(tree.path).toBe('note');
    expect(tree.children?.map(child => child.name)).toEqual([
      'sub',
      'README.md',
    ]);
    const sub = tree.children?.find(child => child.name === 'sub');
    expect(sub?.children?.map(child => child.name)).toEqual(['b.md']);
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
    await expect(web.runtime.load('ext.notes')).resolves.toMatchObject({
      id: 'ext.notes',
      ok: false,
    });
    expect(web.views).toEqual([]);
    expect(web.settings).toEqual([]);

    const desk = runtimeFor('desktop');
    desk.runtime.registerExternal(mod.createRuntimePlugin);
    await expect(desk.runtime.load('ext.notes')).resolves.toEqual({
      id: 'ext.notes',
      ok: true,
    });
    expect(desk.views).toEqual([
      { id: 'ext.notes', labelKey: 'plugin.ext.notes.title' },
    ]);
    expect(desk.settings).toEqual([
      { id: 'ext.notes', labelKey: 'plugin.ext.notes.title' },
    ]);
    expect(desk.runtime.getManifest('ext.notes')?.version).toBe('0.6.3');

    await desk.runtime.unload('ext.notes');
    expect(desk.views).toEqual([]);
    expect(desk.settings).toEqual([]);

    // unload 会摘掉 style；再次 load 必须补回，否则工作区切换后布局错位
    expect(document.querySelectorAll('style[data-ext-notes-css]').length).toBe(
      0,
    );
    await expect(desk.runtime.load('ext.notes')).resolves.toEqual({
      id: 'ext.notes',
      ok: true,
    });
    expect(
      document.querySelectorAll('style[data-ext-notes-css]').length,
    ).toBeGreaterThan(0);
    await desk.runtime.unload('ext.notes');
  }, 60_000);
});
