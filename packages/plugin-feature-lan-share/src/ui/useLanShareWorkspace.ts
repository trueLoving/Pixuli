import { useSyncExternalStore } from 'react';
import type { PluginWorkspaceSnapshot } from '@pixuli/core/plugin-runtime';
import { getLanSharePluginApp } from '../pluginApp';

const EMPTY_SNAPSHOT: PluginWorkspaceSnapshot = {
  localFolders: [],
  selectedFolderPath: null,
  workspaceLocalActive: false,
  workspaceRootPath: null,
};

function subscribe(listener: () => void): () => void {
  const app = getLanSharePluginApp();
  if (!app) return () => {};
  return app.subscribeWorkspace(listener);
}

function getSnapshot(): PluginWorkspaceSnapshot {
  return getLanSharePluginApp()?.getWorkspaceSnapshot() ?? EMPTY_SNAPSHOT;
}

export function useLanShareWorkspace(): PluginWorkspaceSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
