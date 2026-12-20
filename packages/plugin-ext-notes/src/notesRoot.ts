import type { PluginAppApi } from '@pixuli/core/plugin-runtime';
import { loadNotesPluginData, saveNotesPluginData } from './bookmarks';
import {
  DEFAULT_ROOT,
  hasLegacyStoredRoot,
  normalizeRoot,
  readStoredRoot,
} from './helpers';

type NotesRootListener = (root: string) => void;

const listeners = new Set<NotesRootListener>();

export function subscribeNotesRoot(listener: NotesRootListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyNotesRoot(root: string): void {
  const next = normalizeRoot(root);
  for (const listener of listeners) {
    try {
      listener(next);
    } catch {
      // ignore listener errors
    }
  }
}

/** 读当前库笔记根；缺省时把旧全局 localStorage 迁入一次 */
export async function resolveNotesWorkspaceRoot(
  app: PluginAppApi,
): Promise<string> {
  const data = await loadNotesPluginData(app);
  if (typeof data.root === 'string') return data.root;
  const migrated = hasLegacyStoredRoot() ? readStoredRoot() : DEFAULT_ROOT;
  if (app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
    try {
      await saveNotesPluginData(app, { root: migrated });
    } catch {
      // ignore
    }
  }
  return migrated;
}

export async function listNotesRootFolders(
  app: PluginAppApi,
  currentRoot: string,
): Promise<string[]> {
  const vault = app.getVault();
  const folderList = await vault.listFolders();
  const base = normalizeRoot(currentRoot);
  const available = [
    '',
    ...folderList
      .map(normalizeRoot)
      .filter(folder => folder && folder !== base),
  ].filter((folder, index, all) => all.indexOf(folder) === index);
  if (!available.includes(base)) available.unshift(base);
  return available.sort((a, b) => {
    if (a === '') return -1;
    if (b === '') return 1;
    return a.localeCompare(b, 'zh');
  });
}

/** 写入当前库笔记根，并通知已打开的笔记页刷新 */
export async function applyNotesRoot(
  app: PluginAppApi,
  raw: string,
): Promise<string> {
  if (!app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
    throw new Error('No active workspace');
  }
  const next = normalizeRoot(raw);
  if (next) {
    await app.getVault().createFolder(next);
  }
  await saveNotesPluginData(app, { root: next, lastOpenedPath: null });
  notifyNotesRoot(next);
  return next;
}
