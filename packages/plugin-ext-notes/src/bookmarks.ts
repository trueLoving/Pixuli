import type { PluginAppApi } from '@pixuli/core/plugin-runtime';
import { PLUGIN_ID, normalizeRoot, remapBookmarkPaths } from './helpers';

export const NOTES_DATA_VERSION = 1 as const;

/** 工作区级插件数据（`.pixuli/plugins/ext.notes/data.json`） */
export interface NotesPluginData {
  version: typeof NOTES_DATA_VERSION;
  bookmarks: string[];
  /**
   * 旧版按库笔记根；现由插件设置 `ext.notes.root` 保存。
   * 仅供一次性迁移读取，迁移后会从 data.json 移除。
   */
  root?: string;
  /** 旧字段：曾用于重进时恢复上次打开的笔记；现仅兼容读取。 */
  lastOpenedPath: string | null;
}

function uniqueSortedPaths(list: unknown): string[] {
  const raw = Array.isArray(list) ? list : [];
  return [
    ...new Set(
      raw.filter(
        (path): path is string => typeof path === 'string' && path.length > 0,
      ),
    ),
  ].sort((a, b) => a.localeCompare(b, 'zh'));
}

export function parseNotesPluginData(raw: unknown): NotesPluginData {
  const record =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const parsed: NotesPluginData = {
    version: NOTES_DATA_VERSION,
    bookmarks: uniqueSortedPaths(record.bookmarks),
    lastOpenedPath:
      typeof record.lastOpenedPath === 'string' && record.lastOpenedPath
        ? record.lastOpenedPath
        : null,
  };
  if (typeof record.root === 'string') {
    parsed.root = normalizeRoot(record.root);
  }
  return parsed;
}

export function serializeNotesPluginData(
  data: NotesPluginData,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    version: NOTES_DATA_VERSION,
    bookmarks: uniqueSortedPaths(data.bookmarks),
    lastOpenedPath: data.lastOpenedPath || null,
  };
  if (typeof data.root === 'string') {
    payload.root = normalizeRoot(data.root);
  }
  return payload;
}

export async function loadNotesPluginData(
  app: PluginAppApi,
): Promise<NotesPluginData> {
  try {
    const raw = await app.loadPluginData(PLUGIN_ID);
    return parseNotesPluginData(raw);
  } catch {
    return parseNotesPluginData(null);
  }
}

export async function saveNotesPluginData(
  app: PluginAppApi,
  patch: Partial<NotesPluginData>,
): Promise<NotesPluginData> {
  const current = await loadNotesPluginData(app);
  const next = parseNotesPluginData({
    ...serializeNotesPluginData(current),
    ...patch,
    bookmarks: patch.bookmarks ?? current.bookmarks,
    lastOpenedPath:
      patch.lastOpenedPath !== undefined
        ? patch.lastOpenedPath
        : current.lastOpenedPath,
    root: patch.root !== undefined ? patch.root : current.root,
  });
  await app.savePluginData(PLUGIN_ID, serializeNotesPluginData(next));
  return next;
}

export async function loadNotesBookmarks(app: PluginAppApi): Promise<string[]> {
  return (await loadNotesPluginData(app)).bookmarks;
}

export async function saveNotesBookmarks(
  app: PluginAppApi,
  bookmarks: Iterable<string>,
): Promise<string[]> {
  const next = await saveNotesPluginData(app, {
    bookmarks: uniqueSortedPaths([...bookmarks]),
  });
  return next.bookmarks;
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

export { remapBookmarkPaths };
