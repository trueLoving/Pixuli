import type { PluginApi, PluginAppApi } from '@pixuli/core/plugin-runtime';
import {
  DEFAULT_GRAPH_ROOT,
  ROOT_SETTING_KEY,
  normalizeGraphRoot,
} from './graphRoot';

type GraphRootApi = Pick<PluginApi, 'app' | 'settings'>;

type GraphRootListener = (root: string) => void;

const listeners = new Set<GraphRootListener>();

export function subscribeGraphRoot(listener: GraphRootListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyGraphRoot(root: string): void {
  const next = normalizeGraphRoot(root);
  for (const listener of listeners) {
    try {
      listener(next);
    } catch {
      // ignore listener errors
    }
  }
}

/** 读当前库图谱根（插件设置 `ext.graph.root`） */
export async function resolveGraphWorkspaceRoot(
  api: GraphRootApi,
): Promise<string> {
  await api.settings.ready();
  return normalizeGraphRoot(
    api.settings.get<string>(ROOT_SETTING_KEY) || DEFAULT_GRAPH_ROOT,
  );
}

export async function listGraphRootFolders(
  app: PluginAppApi,
  currentRoot: string,
): Promise<string[]> {
  const vault = app.getVault();
  const folderList = await vault.listFolders();
  const base = normalizeGraphRoot(currentRoot);
  const available = [
    DEFAULT_GRAPH_ROOT,
    base,
    ...folderList.map(folder =>
      String(folder ?? '')
        .replace(/\\/g, '/')
        .replace(/^\/+|\/+$/g, ''),
    ),
  ].filter(
    (folder, index, all) =>
      Boolean(folder) &&
      !folder.split('/').some(part => part === '.' || part === '..') &&
      all.indexOf(folder) === index,
  );
  return available.sort((a, b) => a.localeCompare(b, 'zh'));
}

/** 写入当前库图谱根（插件设置），并通知已打开的图谱页刷新 */
export async function applyGraphRoot(
  api: GraphRootApi,
  raw: string,
): Promise<string> {
  if (!api.app.getWorkspaceSnapshot?.()?.workspaceRootPath) {
    throw new Error('No active workspace');
  }
  const next = normalizeGraphRoot(raw);
  await api.app.getVault().createFolder(next);
  await api.settings.set(ROOT_SETTING_KEY, next);
  notifyGraphRoot(next);
  return next;
}
