import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import {
  loadNotesBookmarks,
  loadNotesPluginData,
  parseNotesPluginData,
  saveNotesBookmarks,
  saveNotesPluginData,
  toggleBookmarkPath,
} from '../src/bookmarks';

describe('notes bookmarks', () => {
  it('parses and dedupes bookmark paths', () => {
    expect(parseNotesPluginData(null).bookmarks).toEqual([]);
    expect(
      parseNotesPluginData({
        bookmarks: ['b.md', 'a.md', 'b.md', 3, ''],
      }).bookmarks,
    ).toEqual(['a.md', 'b.md']);
  });

  it('keeps workspace root and last opened path', () => {
    expect(
      parseNotesPluginData({
        bookmarks: [],
        root: '/notes/',
        lastOpenedPath: 'notes/a.md',
      }),
    ).toMatchObject({
      root: 'notes',
      lastOpenedPath: 'notes/a.md',
    });
    expect(parseNotesPluginData({ bookmarks: [] }).root).toBeUndefined();
  });

  it('toggles a path in the list', () => {
    expect(toggleBookmarkPath(['a.md'], 'b.md')).toEqual(['a.md', 'b.md']);
    expect(toggleBookmarkPath(['a.md', 'b.md'], 'a.md')).toEqual(['b.md']);
  });

  it('loads and saves via PluginAppApi', async () => {
    const store = new Map<string, unknown>();
    const app: PluginAppApi = {
      ...createEmptyPluginAppApi('desktop'),
      loadPluginData: async id => store.get(id) ?? null,
      savePluginData: async (id, data) => {
        store.set(id, data);
      },
    };

    expect(await loadNotesBookmarks(app)).toEqual([]);
    await saveNotesBookmarks(app, ['note/b.md', 'note/a.md']);
    expect(store.get('ext.notes')).toEqual({
      version: 1,
      bookmarks: ['note/a.md', 'note/b.md'],
      lastOpenedPath: null,
    });
    expect(await loadNotesBookmarks(app)).toEqual(['note/a.md', 'note/b.md']);
  });

  it('preserves root when saving bookmarks', async () => {
    const store = new Map<string, unknown>();
    const app: PluginAppApi = {
      ...createEmptyPluginAppApi('desktop'),
      loadPluginData: async id => store.get(id) ?? null,
      savePluginData: async (id, data) => {
        store.set(id, data);
      },
    };
    await saveNotesPluginData(app, {
      root: 'notes',
      lastOpenedPath: 'notes/a.md',
    });
    await saveNotesBookmarks(app, ['notes/a.md']);
    expect(await loadNotesPluginData(app)).toMatchObject({
      root: 'notes',
      lastOpenedPath: 'notes/a.md',
      bookmarks: ['notes/a.md'],
    });
  });

  it('returns empty bookmarks when load fails', async () => {
    const app: PluginAppApi = {
      ...createEmptyPluginAppApi('desktop'),
      loadPluginData: async () => {
        throw new Error('boom');
      },
    };
    expect(await loadNotesBookmarks(app)).toEqual([]);
  });

  it('rethrows when save fails', async () => {
    const app: PluginAppApi = {
      ...createEmptyPluginAppApi('desktop'),
      savePluginData: async () => {
        throw new Error('No active workspace');
      },
    };
    await expect(saveNotesBookmarks(app, ['a.md'])).rejects.toThrow(
      'No active workspace',
    );
  });
});
