import {
  getActiveWorkspaceSession,
  patchWorkspaceSession,
  setActiveWorkspaceSession,
  type WorkspaceSessionRecord,
} from '@pixuli/core/workspace-session';
import {
  notifyWorkspaceCleared,
  notifyWorkspaceSessionSwitched,
} from '@/features/library/workspaceAssetBridge';
import { useSourceStore } from '@/features/settings/sourceStore';
import {
  isRootPathReferencedBySessions,
  loadWorkspaceSessionsState,
  removePersistedWorkspaceSession,
  savePersistedWorkspace,
  saveWorkspaceModePref,
  saveWorkspaceSessionsState,
} from '@/features/workspace/workspacePersist';
import {
  cleanupDetachedWorkspaceRoot,
  openVaultWithRoot,
  pickWorkspace,
  refreshAndPersistRootDisplayPath,
} from '@/features/workspace/workspaceSetupService';
import { resetWorkspaceRuntime } from '@/features/workspace/workspaceRuntime';
import type {
  WorkspaceStoreGet,
  WorkspaceStoreSet,
} from '@/features/workspace/workspaceStoreTypes';
import { pauseWorkspacePlugins } from '@/plugins/workspacePlugins';
import { useUIStore } from '@/stores/uiStore';

function persistActiveBrowseMemory(): void {
  const state = loadWorkspaceSessionsState();
  const active = getActiveWorkspaceSession(state);
  if (!active) return;
  const selectedFolderPath = useUIStore.getState().selectedFolderPath;
  const selectedSourceId = useSourceStore.getState().selectedSourceId ?? null;
  saveWorkspaceSessionsState(
    patchWorkspaceSession(state, active.id, {
      selectedFolderPath,
      selectedSourceId,
    }),
  );
}

async function applySessionToRuntime(
  session: WorkspaceSessionRecord,
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  // 先卸第三方并钉松 adapter，再换 vault，保证各库 plugins.json 互不串写
  await pauseWorkspacePlugins();
  resetWorkspaceRuntime();
  const vault = await openVaultWithRoot(session.rootPath);
  const config = vault.getConfig();
  const folderLabel = session.folderLabel ?? config.displayName;
  savePersistedWorkspace(
    session.rootPath,
    config.workspaceId,
    folderLabel,
    session.absolutePath,
  );
  saveWorkspaceModePref('local');

  let sessions = loadWorkspaceSessionsState();
  sessions = setActiveWorkspaceSession(sessions, session.id);
  sessions = patchWorkspaceSession(sessions, session.id, {
    workspaceId: config.workspaceId,
    folderLabel,
    title: session.title || folderLabel,
  });
  saveWorkspaceSessionsState(sessions);

  set({
    mode: 'local',
    rootPath: session.rootPath,
    displayName: folderLabel,
    loading: false,
    error: null,
    reconnect: null,
    syncMessage: null,
    syncOutcome: null,
    syncProgress: null,
    syncPanel: null,
    dirtyFolders: [],
    folderPull: null,
  });
  const restoredSourceId =
    session.selectedSourceId &&
    useSourceStore.getState().getSourceById(session.selectedSourceId)
      ? session.selectedSourceId
      : null;
  // 仅恢复运行时选中；会话记忆已含 selectedSourceId，避免缺失源时被写回抹掉
  useSourceStore.getState().hydrateSelectedSourceId(restoredSourceId);

  const { useWorkspaceViewStore } = await import(
    '@/features/workspace/workspaceViewStore'
  );
  useWorkspaceViewStore.getState().ensureForWorkspace(config.workspaceId, {
    selectedFolderPath: session.selectedFolderPath || '',
    rootLabel: folderLabel || '/',
  });
  notifyWorkspaceSessionSwitched();
  await refreshAndPersistRootDisplayPath(session.rootPath, rootDisplayPath =>
    set({ rootDisplayPath }),
  );
  await get().syncBindingsFromSources();
  await get().refreshLocalAssets();
  await get().refreshSyncStatus();
}

/** 切换到已有会话（换库，不删其它会话） */
export async function switchWorkspaceSession(
  sessionId: string,
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<boolean> {
  const state = loadWorkspaceSessionsState();
  const target = state.sessions.find(session => session.id === sessionId);
  if (!target) return false;
  if (
    state.activeSessionId === sessionId &&
    get().mode === 'local' &&
    get().rootPath === target.rootPath
  ) {
    return true;
  }

  persistActiveBrowseMemory();
  set({ loading: true, error: null });
  try {
    await applySessionToRuntime(target, get, set);
    return true;
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '切换工作区会话失败',
    });
    return false;
  }
}

/**
 * 关闭会话（卸下，不删磁盘）。
 * 若关闭的是活动会话且还有其它会话 → 切过去；否则回到欢迎页。
 */
export async function closeWorkspaceSession(
  sessionId: string,
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  const before = loadWorkspaceSessionsState();
  const closing = before.sessions.find(session => session.id === sessionId);
  const wasActive = before.activeSessionId === sessionId;
  if (wasActive) {
    persistActiveBrowseMemory();
  }

  const after = removePersistedWorkspaceSession(sessionId);
  if (closing?.rootPath && !isRootPathReferencedBySessions(closing.rootPath)) {
    await cleanupDetachedWorkspaceRoot(closing.rootPath);
  }

  if (!wasActive) {
    return;
  }

  const next = getActiveWorkspaceSession(after);
  if (next) {
    set({ loading: true, error: null });
    try {
      await applySessionToRuntime(next, get, set);
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : '切换工作区会话失败',
      });
    }
    return;
  }

  await pauseWorkspacePlugins();
  resetWorkspaceRuntime();
  set({
    mode: 'unset',
    rootPath: null,
    displayName: null,
    rootDisplayPath: null,
    localAssets: [],
    scopedTotal: 0,
    indexPaths: [],
    localFolders: [],
    loading: false,
    pushing: false,
    syncing: false,
    syncStatus: null,
    dirtyFolders: [],
    folderPull: null,
    syncProgress: null,
    syncPanel: null,
    error: null,
    syncMessage: null,
    syncOutcome: null,
    reconnect: null,
  });
  const { useWorkspaceViewStore } = await import(
    '@/features/workspace/workspaceViewStore'
  );
  useWorkspaceViewStore.getState().clear();
  notifyWorkspaceCleared();
}

/** 新开页签：选夹并保留现有会话 */
export async function openNewWorkspaceSession(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  options?: { backend?: 'opfs' | 'fsa' | 'saf' },
): Promise<boolean> {
  persistActiveBrowseMemory();
  return pickWorkspace(get, set, {
    ...options,
    asNewSession: true,
  });
}
