import type { PluginAppApi } from '@pixuli/core/plugin-runtime';
import { PLUGIN_ID } from './helpers';

export const NOTES_DATA_VERSION = 1 as const;

/** 工作区级插件数据：书签路径列表（`.pixuli/plugins/ext.notes/data.json`） */
export interface NotesPluginData {
  version: typeof NOTES_DATA_VERSION;
  bookmarks: string[];
}

export function parseNotesPluginData(raw: unknown): NotesPluginData {
  const record =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(record.bookmarks) ? record.bookmarks : [];
  return {
    version: NOTES_DATA_VERSION,
    bookmarks: [
      ...new Set(
        list.filter(
          (path): path is string => typeof path === 'string' && path.length > 0,
        ),
      ),
    ].sort((a, b) => a.localeCompare(b, 'zh')),
  };
}

export async function loadNotesBookmarks(app: PluginAppApi): Promise<string[]> {
  try {
    const raw = await app.loadPluginData(PLUGIN_ID);
    return parseNotesPluginData(raw).bookmarks;
  } catch {
    return [];
  }
}

export async function saveNotesBookmarks(
  app: PluginAppApi,
  bookmarks: Iterable<string>,
): Promise<string[]> {
  const next = parseNotesPluginData({
    bookmarks: [...bookmarks],
  }).bookmarks;
  await app.savePluginData(PLUGIN_ID, {
    version: NOTES_DATA_VERSION,
    bookmarks: next,
  } satisfies NotesPluginData);
  return next;
}

export function toggleBookmarkPath(
  bookmarks: readonly string[],
  path: string,
): string[] {
  const set = new Set(bookmarks);
  if (set.has(path)) set.delete(path);
  else set.add(path);
  return [...set].sort((a, b) => a.localeCompare(b, 'zh'));
}
