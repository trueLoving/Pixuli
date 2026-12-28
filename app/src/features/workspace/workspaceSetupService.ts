import { flushSync } from 'react-dom';
import { useSourceStore } from '@/features/settings/sourceStore';
import { notifyWorkspaceCleared } from '@/features/library/workspaceAssetBridge';
import {
  clearPersistedWorkspace,
  isRootPathReferencedBySessions,
  loadPersistedWorkspace,
  loadWorkspaceSessionsState,
  removePersistedWorkspaceSession,
  savePersistedWorkspace,
  saveWorkspaceModePref,
} from '@/features/workspace/workspacePersist';
import { resolveWorkspaceRootDisplayPath } from '@/features/workspace/workspacePathDisplay';
import {
  getWorkspaceVault,
  resetWorkspaceRuntime,
  resetWorkspaceSyncEngineOnly,
} from '@/features/workspace/workspaceRuntime';
import type {
  WorkspaceStoreGet,
  WorkspaceStoreSet,
} from '@/features/workspace/workspaceStoreTypes';
import {
  getWorkspaceAdapter,
  isMobileWorkspaceActive,
  isWebWorkspaceActive,
  isWorkspaceAvailable,
} from '@/platforms/workspacePlatform';
import { isMobileWorkspaceAdapter } from '@/platforms/mobile/workspaceAdapter';
import {
  mobileDeleteWorkspace,
  parseMobileRootPath,
} from '@/platforms/mobile/mobileWorkspaceFs';
import { isWebWorkspaceAdapter } from '@/platforms/web/workspaceAdapter';
import {
  deleteFsaDirectoryHandle,
  parseFsaRootPath,
} from '@/platforms/web/fsaWorkspaceFs';
import {
  buildReconnectHint,
  type WorkspaceReconnectHint,
} from '@/features/workspace/fsaReconnect';
import { useUIStore } from '@/stores/uiStore';
import { pauseWorkspacePlugins } from '@/plugins/workspacePlugins';
import { getActiveWorkspaceSession } from '@pixuli/core/workspace-session';
import {
  storedSourcesToWorkspaceBindings,
  type LocalVault,
} from '@pixuli/core/vault';
import type { WorkspacePersist } from '@/features/workspace/workspacePersist';

/** 关设置/工作区 Activity 并同步提交绘制，避免系统选夹对话框背后仍叠着设置页 */
function dismissOverlaysBeforeNativePicker(): void {
  flushSync(() => {
    const ui = useUIStore.getState();
    if (ui.showSettingsModal) ui.closeSettingsModal();
    if (ui.showWorkspaceModal) ui.closeWorkspaceModal();
  });
}

function getAdapter() {
  return getWorkspaceAdapter();
}

export async function cleanupFsaWorkspaceRoot(
  rootPath: string | null,
): Promise<void> {
  if (!rootPath) {
    return;
  }
  const workspaceId = parseFsaRootPath(rootPath);
  if (!workspaceId) {
    return;
  }
  try {
    await deleteFsaDirectoryHandle(workspaceId);
  } catch {
    // ignore stale handle cleanup errors
  }
}

/** 卸下不再被会话引用的应用沙箱工作区目录（`mobile://`）；SAF 本机文件夹不删内容。 */
export async function cleanupMobileSandboxRoot(
  rootPath: string | null,
): Promise<void> {
  if (!rootPath) {
    return;
  }
  const workspaceId = parseMobileRootPath(rootPath);
  if (!workspaceId) {
    return;
  }
  try {
    await mobileDeleteWorkspace(workspaceId);
  } catch {
    // ignore stale sandbox cleanup errors
  }
}

/**
 * 卸下工作区时的本机清理：
 * - Web FSA：删 IndexedDB 句柄（不删用户文件夹）
 * - Mobile 沙箱：递归删除 `Directory.Data/workspaces/<id>/`
 * - Mobile SAF / Desk 真路径：不删用户文件
 */
export async function cleanupDetachedWorkspaceRoot(
  rootPath: string | null,
): Promise<void> {
  await cleanupFsaWorkspaceRoot(rootPath);
  await cleanupMobileSandboxRoot(rootPath);
}

async function pickAdapterRoot(
  adapter: ReturnType<typeof getWorkspaceAdapter>,
  backend?: 'opfs' | 'fsa' | 'saf',
): Promise<boolean> {
  if (backend === 'fsa' && isWebWorkspaceAdapter(adapter)) {
    return adapter.pickFsaRoot();
  }
  if (backend === 'saf' && isMobileWorkspaceAdapter(adapter)) {
    return adapter.pickSafRoot();
  }
  return adapter.pickRoot();
}

function readFolderLabel(
  adapter: ReturnType<typeof getWorkspaceAdapter>,
): string | null {
  if (isWebWorkspaceAdapter(adapter) || isMobileWorkspaceAdapter(adapter)) {
    return adapter.getFolderLabel();
  }
  return null;
}

export async function openVaultWithRoot(rootPath: string): Promise<LocalVault> {
  const adapter = getAdapter();
  if ('setRootPath' in adapter && typeof adapter.setRootPath === 'function') {
    adapter.setRootPath(rootPath);
  }
  if (window.workspaceAPI) {
    await window.workspaceAPI.setRoot(rootPath);
  }
  const vault = getWorkspaceVault();
  await vault.open();
  return vault;
}

export async function refreshAndPersistRootDisplayPath(
  rootPath: string | null,
  apply: (rootDisplayPath: string | null) => void,
): Promise<void> {
  const persisted = loadPersistedWorkspace();
  const resolved = await resolveWorkspaceRootDisplayPath(
    rootPath,
    persisted?.absolutePath,
  );
  apply(resolved);
  if (
    resolved &&
    rootPath?.startsWith('fsa://') &&
    persisted?.rootPath === rootPath &&
    resolved !== persisted.absolutePath
  ) {
    savePersistedWorkspace(
      persisted.rootPath,
      persisted.workspaceId,
      persisted.folderLabel,
      resolved,
    );
  }
}

export async function initializeWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  if (!isWorkspaceAvailable()) {
    set({
      mode: 'unset',
      error: isWebWorkspaceActive()
        ? '当前浏览器不支持本地工作区（需 OPFS 或文件夹访问 API）'
        : isMobileWorkspaceActive()
          ? '当前设备无法初始化本地工作区'
          : null,
    });
    return;
  }

  const persisted = loadPersistedWorkspace();
  if (!persisted?.rootPath) {
    set({ mode: 'unset' });
    return;
  }

  set({ loading: true, error: null, reconnect: null });
  try {
    const vault = await openVaultWithRoot(persisted.rootPath);
    const config = vault.getConfig();
    const folderLabel =
      persisted.folderLabel ?? readFolderLabel(getAdapter()) ?? undefined;
    savePersistedWorkspace(persisted.rootPath, config.workspaceId, folderLabel);
    saveWorkspaceModePref('local');
    set({
      mode: 'local',
      rootPath: persisted.rootPath,
      displayName: folderLabel ?? config.displayName,
      loading: false,
      reconnect: null,
    });
    const activeSession = getActiveWorkspaceSession(
      loadWorkspaceSessionsState(),
    );
    const { useWorkspaceViewStore } = await import(
      '@/features/workspace/workspaceViewStore'
    );
    useWorkspaceViewStore.getState().ensureForWorkspace(config.workspaceId, {
      selectedFolderPath: activeSession?.selectedFolderPath ?? '',
      rootLabel: folderLabel ?? config.displayName ?? '/',
    });
    await refreshAndPersistRootDisplayPath(
      persisted.rootPath,
      rootDisplayPath => set({ rootDisplayPath }),
    );
    await get().syncBindingsFromSources();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
  } catch (error) {
    const message = error instanceof Error ? error.message : '工作区初始化失败';
    set({
      mode: 'unset',
      loading: false,
      error: message,
      reconnect: buildReconnectHint(
        persisted.rootPath,
        persisted.folderLabel,
        message,
      ),
    });
  }
}

export async function resumeLocalWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<boolean> {
  if (!isWorkspaceAvailable()) {
    return false;
  }
  const persisted = loadPersistedWorkspace();
  if (!persisted?.rootPath) {
    set({ mode: 'unset' });
    return false;
  }

  set({ loading: true, error: null, reconnect: null });
  try {
    await pauseWorkspacePlugins();
    resetWorkspaceRuntime();
    const vault = await openVaultWithRoot(persisted.rootPath);
    const config = vault.getConfig();
    const folderLabel =
      persisted.folderLabel ?? readFolderLabel(getAdapter()) ?? undefined;
    saveWorkspaceModePref('local');
    set({
      mode: 'local',
      rootPath: persisted.rootPath,
      displayName: folderLabel ?? config.displayName,
      loading: false,
      syncMessage: null,
      syncOutcome: null,
      reconnect: null,
    });
    const activeSession = getActiveWorkspaceSession(
      loadWorkspaceSessionsState(),
    );
    const { useWorkspaceViewStore } = await import(
      '@/features/workspace/workspaceViewStore'
    );
    useWorkspaceViewStore.getState().ensureForWorkspace(config.workspaceId, {
      selectedFolderPath: activeSession?.selectedFolderPath ?? '',
      rootLabel: folderLabel ?? config.displayName ?? '/',
    });
    await refreshAndPersistRootDisplayPath(
      persisted.rootPath,
      rootDisplayPath => set({ rootDisplayPath }),
    );
    await get().syncBindingsFromSources();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    return true;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '恢复本地工作区失败';
    set({
      mode: 'unset',
      loading: false,
      error: message,
      reconnect: buildReconnectHint(
        persisted.rootPath,
        persisted.folderLabel,
        message,
      ),
    });
    return false;
  }
}

/**
 * 用户手势下恢复本机文件夹工作区：
 * - Web FSA：先重新授权已保存句柄，失败则请用户再选同一文件夹
 * - Mobile SAF：系统可能收回授权，请用户再选同一文件夹
 */
export async function reconnectWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<boolean> {
  if (!isWorkspaceAvailable()) {
    return false;
  }
  if (isWebWorkspaceActive()) {
    return reconnectFsaWorkspace(get, set);
  }
  if (isMobileWorkspaceActive()) {
    return reconnectSafWorkspace(get, set);
  }
  return false;
}

async function reconnectFsaWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<boolean> {
  const persisted = loadPersistedWorkspace();
  const hint = get().reconnect;
  const rootPath = hint?.rootPath ?? persisted?.rootPath ?? null;
  const workspaceId = rootPath ? parseFsaRootPath(rootPath) : null;
  if (!rootPath || !workspaceId || !persisted) {
    return false;
  }

  set({ loading: true, error: null });
  try {
    await pauseWorkspacePlugins();
    resetWorkspaceRuntime();
    const adapter = getAdapter();
    if (!isWebWorkspaceAdapter(adapter)) {
      set({ loading: false });
      return false;
    }

    adapter.setRootPath(rootPath);
    let restored = await adapter.restoreFsaPermission();
    if (!restored) {
      restored = await adapter.rebindFsaRoot(workspaceId);
    }
    if (!restored || !adapter.getRootPath()) {
      set({
        loading: false,
        error: 'workspace.reconnectFailed',
        reconnect: buildReconnectHint(
          rootPath,
          hint?.folderLabel ?? persisted.folderLabel,
          'Folder permission denied',
        ),
      });
      return false;
    }

    return finishReconnect(get, set, adapter, persisted, hint);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'workspace.reconnectFailed';
    set({
      mode: 'unset',
      loading: false,
      error: message,
      reconnect: buildReconnectHint(
        rootPath,
        hint?.folderLabel ?? persisted.folderLabel,
        message,
      ),
    });
    return false;
  }
}

async function reconnectSafWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<boolean> {
  const persisted = loadPersistedWorkspace();
  const hint = get().reconnect;
  const rootPath = hint?.rootPath ?? persisted?.rootPath ?? null;
  if (!rootPath?.startsWith('mobile-saf://') || !persisted) {
    return false;
  }

  set({ loading: true, error: null });
  try {
    await pauseWorkspacePlugins();
    resetWorkspaceRuntime();
    const adapter = getAdapter();
    if (!isMobileWorkspaceAdapter(adapter)) {
      set({ loading: false });
      return false;
    }

    adapter.setRootPath(rootPath);
    let restored = await adapter.ensureSafAccess();
    if (!restored) {
      restored = await adapter.rebindSafRoot();
    }
    if (!restored || !adapter.getRootPath()) {
      set({
        loading: false,
        error: 'workspace.reconnectFailed',
        reconnect: buildReconnectHint(
          rootPath,
          hint?.folderLabel ?? persisted.folderLabel,
          'Folder permission denied',
        ),
      });
      return false;
    }

    return finishReconnect(get, set, adapter, persisted, hint);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'workspace.reconnectFailed';
    set({
      mode: 'unset',
      loading: false,
      error: message,
      reconnect: buildReconnectHint(
        rootPath,
        hint?.folderLabel ?? persisted.folderLabel,
        message,
      ),
    });
    return false;
  }
}

async function finishReconnect(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  adapter: ReturnType<typeof getAdapter>,
  persisted: WorkspacePersist,
  hint: WorkspaceReconnectHint | null,
): Promise<boolean> {
  const nextRoot = adapter.getRootPath()!;
  const folderLabel =
    readFolderLabel(adapter) ??
    hint?.folderLabel ??
    persisted.folderLabel ??
    undefined;
  const vault = await openVaultWithRoot(nextRoot);
  const config = vault.getConfig();
  savePersistedWorkspace(
    nextRoot,
    config.workspaceId,
    folderLabel,
    nextRoot.startsWith('mobile-saf://') ? folderLabel : undefined,
  );
  saveWorkspaceModePref('local');
  set({
    mode: 'local',
    rootPath: nextRoot,
    displayName: folderLabel ?? config.displayName,
    loading: false,
    error: null,
    reconnect: null,
    syncMessage: null,
    syncOutcome: null,
  });
  await refreshAndPersistRootDisplayPath(nextRoot, rootDisplayPath =>
    set({ rootDisplayPath }),
  );
  await get().syncBindingsFromSources();
  await get().refreshLocalAssets();
  await get().refreshSyncStatus();
  return true;
}

export async function syncBindingsFromSources(
  get: WorkspaceStoreGet,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  const { resolveBoundSourceIdsForActiveSession } = await import(
    '@/features/workspace/workspaceSessionBindings'
  );
  const sources = useSourceStore.getState().sources;
  const vault = getWorkspaceVault();
  const config = vault.getConfig();
  const boundIds = new Set(
    resolveBoundSourceIdsForActiveSession({
      vaultBindingIds: (config?.bindings ?? []).map(binding => binding.id),
      allSourceIds: sources.map(source => source.id),
    }),
  );
  const scoped = sources.filter(source => boundIds.has(source.id));
  await vault.upsertBindings(storedSourcesToWorkspaceBindings(scoped), {
    replace: true,
  });
  resetWorkspaceSyncEngineOnly();
}

export async function pickWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  options?: {
    pullAfter?: boolean;
    backend?: 'opfs' | 'fsa' | 'saf';
    /** 新开页签：保留现有会话与其 FSA */
    asNewSession?: boolean;
  },
): Promise<boolean> {
  if (!isWorkspaceAvailable()) {
    return false;
  }

  const previousRootPath = get().rootPath;
  const previousDisplayName = get().displayName;
  const hadLocal = get().mode === 'local' && Boolean(previousRootPath);
  const asNewSession = Boolean(options?.asNewSession);
  const previousActiveId = loadWorkspaceSessionsState().activeSessionId;

  dismissOverlaysBeforeNativePicker();
  set({ loading: true, error: null, reconnect: null });
  try {
    await pauseWorkspacePlugins();
    resetWorkspaceRuntime();
    const adapter = getAdapter();
    const picked = await pickAdapterRoot(adapter, options?.backend);
    if (!picked || !adapter.getRootPath()) {
      if (hadLocal && previousRootPath) {
        await openVaultWithRoot(previousRootPath);
        set({
          mode: 'local',
          rootPath: previousRootPath,
          displayName: previousDisplayName,
          loading: false,
        });
        await get().refreshLocalAssets();
        await get().refreshSyncStatus();
      } else {
        set({ loading: false });
      }
      return false;
    }

    const rootPath = adapter.getRootPath()!;
    const folderLabel = readFolderLabel(adapter) ?? undefined;
    const vault = await openVaultWithRoot(rootPath);
    const config = vault.getConfig();

    // 管理工作区「更换文件夹」：卸下旧活动会话，避免会话表堆积
    if (
      !asNewSession &&
      previousActiveId &&
      previousRootPath &&
      previousRootPath !== rootPath
    ) {
      removePersistedWorkspaceSession(previousActiveId);
    }

    savePersistedWorkspace(
      rootPath,
      config.workspaceId,
      folderLabel,
      rootPath.startsWith('mobile-saf://') ? folderLabel : undefined,
    );
    saveWorkspaceModePref('local');

    if (
      previousRootPath &&
      previousRootPath !== rootPath &&
      !isRootPathReferencedBySessions(previousRootPath)
    ) {
      await cleanupDetachedWorkspaceRoot(previousRootPath);
    }

    set({
      mode: 'local',
      rootPath,
      displayName: folderLabel ?? config.displayName,
      loading: false,
      syncMessage: null,
      syncOutcome: null,
      reconnect: null,
    });
    const { useWorkspaceViewStore } = await import(
      '@/features/workspace/workspaceViewStore'
    );
    useWorkspaceViewStore.getState().ensureForWorkspace(config.workspaceId, {
      selectedFolderPath: '',
      rootLabel: folderLabel ?? config.displayName ?? '/',
    });
    if (asNewSession) {
      // 新工作区：运行时清空选中源；绑定隔离由空 boundSourceIds + sync 过滤保证
      useSourceStore.getState().hydrateSelectedSourceId(null);
      const { notifyWorkspaceSessionSwitched } = await import(
        '@/features/library/workspaceAssetBridge'
      );
      notifyWorkspaceSessionSwitched();
    }
    await refreshAndPersistRootDisplayPath(rootPath, rootDisplayPath =>
      set({ rootDisplayPath }),
    );
    await get().syncBindingsFromSources();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    if (options?.pullAfter) {
      await get().pullFromRemote();
    }
    return true;
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '选择工作区失败',
    });
    return false;
  }
}

export async function clearWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  const activeId = loadWorkspaceSessionsState().activeSessionId;
  if (activeId) {
    const { closeWorkspaceSession } = await import(
      '@/features/workspace/workspaceSessionActions'
    );
    await closeWorkspaceSession(activeId, get, set);
    return;
  }

  const { rootPath } = get();
  await cleanupDetachedWorkspaceRoot(rootPath);
  clearPersistedWorkspace();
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
  notifyWorkspaceCleared();
}
