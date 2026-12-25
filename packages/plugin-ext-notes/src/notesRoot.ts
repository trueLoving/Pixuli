import type { PluginApi, PluginAppApi } from '@pixuli/core/plugin-runtime';
import {
  loadNotesPluginData,
  saveNotesPluginData,
  serializeNotesPluginData,
} from './bookmarks';
import {
  DEFAULT_ROOT,
  PLUGIN_ID,
  ROOT_SETTING_KEY,
  clearLegacyStoredRoot,
  hasLegacyStoredRoot,
  normalizeRoot,
  readStoredRoot,
} from './helpers';

type NotesRootApi = Pick<PluginApi, 'app' | 'settings'>;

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

/** 去掉 data.json 里已迁走的旧 `root` 字段 */
async function clearLegacyDataRoot(app: PluginAppApi): Promise<void> {
  const data = await loadNotesPluginData(app);
  if (data.root === undefined) return;
  const { root: _legacy, ...rest } = data;
  await app.savePluginData(PLUGIN_ID, serializeNotesPluginData(rest));
}

/**
 * 读当前库笔记根（插件设置 `ext.notes.root`）。
 * 设置里尚未写出时，把旧的 data.json `root` / 全局 localStorage 迁入一次。
 */
export async function resolveNotesWorkspaceRoot(
  api: NotesRootApi,
): Promise<string> {
  await api.settings.ready();
  if (api.settings.isSet(ROOT_SETTING_KEY)) {
    clearLegacyStoredRoot();
    return normalizeRoot(api.settings.get<string>(ROOT_SETTING_KEY));
  }
  const hasWorkspace = Boolean(
    api.app.getWorkspaceSnapshot?.()?.workspaceRootPath,
  );
  if (!hasWorkspace) return DEFAULT_ROOT;
  const data = await loadNotesPluginData(api.app);
  const fromLocalStorage = hasLegacyStoredRoot();
  const legacy =
    data.root !== undefined
      ? data.root
      : fromLocalStorage
        ? readStoredRoot()
        : undefined;
  if (legacy === undefined) return DEFAULT_ROOT;
  try {
    await api.settings.set(ROOT_SETTING_KEY, legacy);
    await clearLegacyDataRoot(api.app);
    if (fromLocalStorage) clearLegacyStoredRoot();
  } catch {
    // 迁移失败不挡住读取
  }
  return legacy;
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

/** 写入当前库笔记根（插件设置），并通知已打开的笔记页刷新 */
export async function applyNotesRoot(
  api: NotesRootApi,
  raw: string,
): Promise<string> {
  if (!api.app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
    throw new Error('No active workspace');
  }
  const next = normalizeRoot(raw);
  if (next) {
    await api.app.getVault().createFolder(next);
  }
  await api.settings.set(ROOT_SETTING_KEY, next);
  await saveNotesPluginData(api.app, { lastOpenedPath: null });
  await clearLegacyDataRoot(api.app);
  clearLegacyStoredRoot();
  notifyNotesRoot(next);
  return next;
}
