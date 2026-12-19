import {
  buildSyncErrorOutcome,
  buildSyncResultOutcome,
  type SyncRunOutcome,
} from '@/features/workspace/syncOutcome';
import { useSourceStore } from '@/features/settings/sourceStore';
import {
  getWorkspaceSyncEngine,
  getWorkspaceVault,
  resolveSelectedProvider,
} from '@/features/workspace/workspaceRuntime';
import { useUIStore } from '@/stores/uiStore';
import type {
  WorkspaceStoreGet,
  WorkspaceStoreSet,
} from '@/features/workspace/workspaceStoreTypes';
import {
  createSyncTimingLog,
  deleteLatestSyncCheckpoint,
  readLatestCheckpointMeta,
  restoreLatestSyncCheckpoint,
  writeLatestSyncCheckpoint,
  type SyncCheckpointMeta,
} from '@pixuli/core/vault';
import { LogActionType, LogStatus } from '@pixuli/core/types';
import { recordOperationLog } from '@/plugins/recordOperationLog';
import {
  dirtyFoldersFromStatus,
  normalizeFolderSyncKey,
} from '@/features/workspace/folderSyncUi';
import { resolveSyncViewBackAction } from '@/features/workspace/syncPanelNavigation';
import {
  createEmptySyncPanelState,
  resolveSyncRunPullMode,
} from '@/features/workspace/syncPanelState';
import { loadSyncPullModeDefault } from '@/features/workspace/syncPullModeUi';
import {
  hasPushableVaultEntries,
  shouldSkipEmptyPush,
} from '@/features/workspace/syncPushGuards';

export function openSyncPanel(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): void {
  const current = get().syncPanel;
  // 同步进行中：再打开回到进度（不同步锁库时可切走继续浏览）
  if (get().syncing) {
    set({
      syncPanel: {
        ...(current ?? createEmptySyncPanelState()),
        step: 'running',
        outcome: null,
      },
    });
    useUIStore.getState().openSyncDirectionModal();
    return;
  }
  // 结果态未点关闭时保留；其余情况从选方向开始
  if (current?.step === 'result' && current.outcome) {
    useUIStore.getState().openSyncDirectionModal();
    return;
  }
  if (current?.step === 'preview' || current?.step === 'choose') {
    useUIStore.getState().openSyncDirectionModal();
    return;
  }
  set({
    syncPanel: createEmptySyncPanelState(),
    syncProgress: null,
  });
  useUIStore.getState().openSyncDirectionModal();
}

/** 离开同步视图；进行中保留 panel 以便再进来回看进度。 */
export function closeSyncPanel(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): void {
  useUIStore.getState().closeSyncDirectionModal();
  if (get().syncing) {
    return;
  }
  set({ syncPanel: null, syncProgress: null });
}

export function backToSyncChoose(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): void {
  if (get().syncing) return;
  set({
    syncPanel: createEmptySyncPanelState(),
    syncProgress: null,
  });
}

/** 结果页「完成」：回到选方向，仍留在同步 Activity。 */
export function dismissSyncResult(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): void {
  if (get().syncing) return;
  set({
    syncPanel: createEmptySyncPanelState(),
    syncProgress: null,
  });
}

/**
 * Esc / 系统返回：预览回选方向；结果回选方向；进行中仅离开视图；
 * 选方向则离开同步 Activity。
 */
export function handleSyncViewBack(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): void {
  const step = get().syncPanel?.step ?? 'choose';
  const action = resolveSyncViewBackAction(step, get().syncing);
  if (action === 'backToChoose') {
    backToSyncChoose(get, set);
    return;
  }
  if (action === 'dismissResult') {
    dismissSyncResult(get, set);
    return;
  }
  if (action === 'closeModalOnly') {
    useUIStore.getState().closeSyncDirectionModal();
    return;
  }
  closeSyncPanel(get, set);
}

export async function loadSyncPreview(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  direction: 'push' | 'pull',
): Promise<void> {
  if (get().mode !== 'local') {
    set({
      syncPanel: {
        step: 'preview',
        direction,
        preview: null,
        previewLoading: false,
        previewError: null,
        outcome: {
          kind: 'error',
          parts: [{ key: 'workspace.syncNeedsLocal' }],
        },
      },
    });
    return;
  }
  if (resolveSelectedProvider() === null) {
    set({
      syncPanel: {
        step: 'result',
        direction,
        preview: null,
        previewLoading: false,
        previewError: null,
        outcome: {
          kind: 'error',
          parts: [{ key: 'workspace.syncNeedsRemote' }],
        },
      },
    });
    return;
  }

  const pullModeDefault = await loadSyncPullModeDefault();
  set({
    syncPanel: {
      step: 'preview',
      direction,
      preview: null,
      previewLoading: true,
      previewError: null,
      outcome: null,
      pullMode: pullModeDefault,
    },
  });

  try {
    const preview = await getWorkspaceSyncEngine().preview({
      direction,
      bindingId: useSourceStore.getState().selectedSourceId ?? undefined,
    });
    set({
      syncPanel: {
        step: 'preview',
        direction,
        preview,
        previewLoading: false,
        previewError: null,
        outcome: null,
        pullMode: get().syncPanel?.pullMode ?? pullModeDefault,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to load sync preview';
    set({
      syncPanel: {
        step: 'preview',
        direction,
        preview: null,
        previewLoading: false,
        previewError: message,
        outcome: null,
        pullMode: get().syncPanel?.pullMode ?? pullModeDefault,
      },
    });
  }
}

/** 同步台预览：切换 pull 范围（懒拉 / 全量脏夹） */
export function setSyncPullMode(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  pullMode: 'lazy' | 'all-dirty',
): void {
  const current = get().syncPanel;
  if (!current || current.step !== 'preview') return;
  set({
    syncPanel: {
      ...current,
      pullMode,
    },
  });
}

export async function refreshSyncStatus(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  try {
    const bindingId = useSourceStore.getState().selectedSourceId ?? undefined;
    const status = await getWorkspaceSyncEngine().getStatus(bindingId);
    set({
      syncStatus: status,
      dirtyFolders: dirtyFoldersFromStatus(status, bindingId),
    });
  } catch {
    // ignore status refresh errors
  }
}

export async function runWorkspaceSync(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  direction: 'push' | 'pull' | 'both' = 'both',
): Promise<SyncRunOutcome> {
  const startedAt = Date.now();
  const panelDirection = direction === 'both' ? null : direction;

  if (get().mode !== 'local') {
    const outcome: SyncRunOutcome = {
      kind: 'error',
      parts: [{ key: 'workspace.syncNeedsLocal' }],
    };
    set({
      error: null,
      syncOutcome: outcome,
      syncMessage: null,
      syncPanel: {
        step: 'result',
        direction: panelDirection,
        preview: get().syncPanel?.preview ?? null,
        previewLoading: false,
        previewError: null,
        outcome,
      },
    });
    return outcome;
  }

  if (resolveSelectedProvider() === null) {
    const outcome: SyncRunOutcome = {
      kind: 'error',
      parts: [{ key: 'workspace.syncNeedsRemote' }],
    };
    set({
      error: null,
      syncOutcome: outcome,
      syncMessage: null,
      syncPanel: {
        step: 'result',
        direction: panelDirection,
        preview: get().syncPanel?.preview ?? null,
        previewLoading: false,
        previewError: null,
        outcome,
      },
    });
    return outcome;
  }

  if (direction === 'push') {
    const entries = await getWorkspaceVault().list({ includeDeleted: true });
    const hasPushable = hasPushableVaultEntries(entries);
    const bindingId = useSourceStore.getState().selectedSourceId ?? undefined;
    const status = await getWorkspaceSyncEngine().getStatus(bindingId);
    if (shouldSkipEmptyPush(hasPushable, status.pendingPush)) {
      const outcome: SyncRunOutcome = {
        kind: 'info',
        parts: [{ key: 'workspace.syncNothingToPush' }],
      };
      set({
        syncOutcome: outcome,
        syncMessage: null,
        error: null,
        syncPanel: {
          step: 'result',
          direction: 'push',
          preview: get().syncPanel?.preview ?? null,
          previewLoading: false,
          previewError: null,
          outcome,
        },
      });
      return outcome;
    }
  }

  // 切到 running 会重写 syncPanel；必须先记下预览里的当次 pullMode
  const previewPullMode = get().syncPanel?.pullMode;
  set({
    syncing: true,
    pushing: direction === 'push' || direction === 'both',
    error: null,
    syncMessage: null,
    syncOutcome: null,
    syncProgress: { phase: 'negotiate', completed: 0, total: 0 },
    syncPanel: {
      step: 'running',
      direction: panelDirection,
      preview: get().syncPanel?.preview ?? null,
      previewLoading: false,
      previewError: null,
      outcome: null,
      pullMode: previewPullMode,
    },
  });

  const timing = createSyncTimingLog(`workspace.${direction}`);
  try {
    const selectedFolder =
      useUIStore.getState().selectedFolderPath?.trim() ?? '';
    const pullMode = resolveSyncRunPullMode(
      { pullMode: previewPullMode },
      await loadSyncPullModeDefault(),
    );
    const result = await getWorkspaceSyncEngine().run({
      direction,
      bindingId: useSourceStore.getState().selectedSourceId ?? undefined,
      pullMode:
        direction === 'pull' || direction === 'both' ? pullMode : undefined,
      pathPrefix: pullMode === 'all-dirty' ? undefined : selectedFolder,
      onProgress: event => {
        set({ syncProgress: event });
      },
    });
    timing.mark('engineRun', {
      pushed: result.pushed,
      pulled: result.pulled,
      engineTimings: result.timings ?? null,
    });
    await get().refreshLocalFolders();
    timing.mark('refreshFolders');
    await get().refreshLocalAssets();
    timing.mark('refreshAssets');
    await get().refreshSyncStatus();
    timing.mark('refreshStatus');

    if (result.remoteAhead) {
      const outcome: SyncRunOutcome = {
        kind: 'error',
        parts: [{ key: 'workspace.syncRemoteAhead' }],
        errors: result.errors,
      };
      set({
        syncing: false,
        pushing: false,
        error: null,
        syncOutcome: outcome,
        syncProgress: null,
        syncPanel: {
          step: 'result',
          direction: panelDirection,
          preview: get().syncPanel?.preview ?? null,
          previewLoading: false,
          previewError: null,
          outcome,
        },
      });
      const timed = timing.done({ remoteAhead: true });
      recordOperationLog(LogActionType.SYNC, LogStatus.FAILED, {
        duration: Date.now() - startedAt,
        details: {
          direction,
          remoteAhead: true,
          phasesMs: timed.phases,
          engineTimings: result.timings ?? null,
        },
        error: 'remote_ahead',
      });
      return outcome;
    }

    if (result.errors.length > 0) {
      const outcome = buildSyncErrorOutcome(result);
      set({
        syncing: false,
        pushing: false,
        error: outcome.rawMessage ?? null,
        syncOutcome: outcome,
        syncProgress: null,
        syncPanel: {
          step: 'result',
          direction: panelDirection,
          preview: get().syncPanel?.preview ?? null,
          previewLoading: false,
          previewError: null,
          outcome,
        },
      });
      const timed = timing.done({ errors: result.errors.length });
      recordOperationLog(LogActionType.SYNC, LogStatus.FAILED, {
        duration: Date.now() - startedAt,
        details: {
          direction,
          pushed: result.pushed,
          pulled: result.pulled,
          errorCount: result.errors.length,
          phasesMs: timed.phases,
          engineTimings: result.timings ?? null,
        },
        error: outcome.rawMessage,
      });
      return outcome;
    }

    let checkpointMeta: SyncCheckpointMeta | null = null;
    let checkpointPhasesMs: Record<string, number> | null = null;
    let checkpointClearMode: string | null = null;
    let checkpointAdapterKind: string | null = null;
    let checkpointAdapterRoot: string | null = null;
    let checkpointCopied: number | null = null;
    let checkpointSkippedUnchanged: number | null = null;
    try {
      const bindingId = useSourceStore.getState().selectedSourceId ?? undefined;
      const status = await getWorkspaceSyncEngine().getStatus(bindingId);
      const treeRevision = bindingId
        ? (status.bindings[bindingId]?.treeRevision ?? null)
        : status.lastSyncAt
          ? (Object.values(status.bindings)[0]?.treeRevision ?? null)
          : null;
      const checkpoint = await writeLatestSyncCheckpoint(getWorkspaceVault(), {
        bindingId,
        treeRevision,
      });
      checkpointMeta = checkpoint.meta;
      checkpointPhasesMs = checkpoint.phasesMs;
      checkpointClearMode = checkpoint.clearMode;
      checkpointAdapterKind = checkpoint.adapterKind;
      checkpointAdapterRoot = checkpoint.adapterRoot;
      checkpointCopied = checkpoint.copied;
      checkpointSkippedUnchanged = checkpoint.skippedUnchanged;
      timing.mark('checkpoint', {
        fileCount: checkpointMeta.fileCount,
        folderCount: checkpointMeta.folderCount,
        phasesMs: checkpointPhasesMs,
        clearMode: checkpointClearMode,
        adapterKind: checkpointAdapterKind,
        adapterRoot: checkpointAdapterRoot,
        copied: checkpointCopied,
        skippedUnchanged: checkpointSkippedUnchanged,
      });
    } catch (error) {
      // 检查点失败不阻断同步成功反馈
      timing.mark('checkpointFailed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    const outcome = buildSyncResultOutcome(result);
    set({
      syncing: false,
      pushing: false,
      syncOutcome: outcome,
      error: null,
      syncProgress: null,
      syncPanel: {
        step: 'result',
        direction: panelDirection,
        preview: get().syncPanel?.preview ?? null,
        previewLoading: false,
        previewError: null,
        outcome,
      },
    });
    const timed = timing.done({
      pushed: result.pushed,
      pulled: result.pulled,
      checkpointFiles: checkpointMeta?.fileCount ?? null,
    });
    recordOperationLog(LogActionType.SYNC, LogStatus.SUCCESS, {
      duration: Date.now() - startedAt,
      details: {
        direction,
        pushed: result.pushed,
        pulled: result.pulled,
        conflicts: result.conflicts.length,
        dirtyFolders: result.dirtyFolders?.length ?? 0,
        phasesMs: timed.phases,
        engineTimings: result.timings ?? null,
        checkpointFiles: checkpointMeta?.fileCount ?? null,
        checkpointPhasesMs,
        checkpointClearMode,
        checkpointAdapterKind,
        checkpointAdapterRoot,
        checkpointCopied,
        checkpointSkippedUnchanged,
      },
    });
    return outcome;
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : undefined;
    const outcome: SyncRunOutcome = {
      kind: 'error',
      parts: [{ key: 'workspace.syncFailed' }],
      rawMessage,
      errors: rawMessage ? [{ path: direction, message: rawMessage }] : [],
    };
    set({
      syncing: false,
      pushing: false,
      error: rawMessage ?? null,
      syncOutcome: outcome,
      syncProgress: null,
      syncPanel: {
        step: 'result',
        direction: panelDirection,
        preview: get().syncPanel?.preview ?? null,
        previewLoading: false,
        previewError: null,
        outcome,
      },
    });
    recordOperationLog(LogActionType.SYNC, LogStatus.FAILED, {
      duration: Date.now() - startedAt,
      details: { direction },
      error: rawMessage,
    });
    return outcome;
  }
}

export async function getLatestCheckpointMeta(): Promise<SyncCheckpointMeta | null> {
  try {
    return await readLatestCheckpointMeta(getWorkspaceVault().adapter);
  } catch {
    return null;
  }
}

/** 恢复到最近一次同步成功时的本地检查点 */
export async function restoreWorkspaceCheckpoint(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<SyncRunOutcome> {
  if (get().mode !== 'local') {
    const outcome: SyncRunOutcome = {
      kind: 'error',
      parts: [{ key: 'workspace.syncNeedsLocal' }],
    };
    set({ error: null, syncOutcome: outcome, syncMessage: null });
    return outcome;
  }

  set({
    syncing: true,
    pushing: false,
    error: null,
    syncMessage: null,
    syncOutcome: null,
  });

  try {
    const result = await restoreLatestSyncCheckpoint(getWorkspaceVault());
    await get().refreshLocalFolders();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    const checkpointOutcome: SyncRunOutcome = {
      kind: 'success',
      parts: [
        {
          key: 'workspace.checkpointRestoreDone',
          params: {
            restored: result.restored,
            removed: result.removed,
          },
        },
      ],
    };
    set({
      syncing: false,
      syncOutcome: checkpointOutcome,
      error: null,
    });
    return checkpointOutcome;
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : undefined;
    const outcome: SyncRunOutcome = {
      kind: 'error',
      parts: [{ key: 'workspace.checkpointRestoreFailed' }],
      rawMessage,
    };
    set({
      syncing: false,
      error: rawMessage ?? null,
      syncOutcome: outcome,
    });
    return outcome;
  }
}

export async function clearWorkspaceCheckpoint(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  await deleteLatestSyncCheckpoint(getWorkspaceVault().adapter);
  set({ error: null });
}

/** 进入文件夹时：若该层 stamp 为脏则浅拉取一层 */
export async function pullDirtyFolderIfNeeded(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  folderPath: string | null | undefined,
  options?: { force?: boolean },
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  if (resolveSelectedProvider() === null) {
    return;
  }
  const folderKey = normalizeFolderSyncKey(folderPath);
  try {
    const engine = getWorkspaceSyncEngine();
    const bindingId = useSourceStore.getState().selectedSourceId ?? undefined;
    const dirty = await engine.listDirtyFolders(bindingId);
    set({ dirtyFolders: dirty });

    if (!dirty.includes(folderKey)) {
      if (get().folderPull?.folderKey === folderKey) {
        set({ folderPull: null });
      }
      return;
    }

    if (
      !options?.force &&
      get().folderPull?.folderKey === folderKey &&
      get().folderPull?.status === 'pulling'
    ) {
      return;
    }

    set({
      folderPull: { folderKey, status: 'pulling' },
    });

    const result = await engine.syncFolder(folderKey, {
      bindingId,
      direction: 'pull',
    });

    if (result.errors.length > 0) {
      const errorMessage = result.errors.map(item => item.message).join('；');
      if (get().folderPull?.folderKey === folderKey) {
        set({
          folderPull: {
            folderKey,
            status: 'error',
            errorMessage,
          },
        });
      }
      return;
    }

    await get().refreshLocalFolders();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    if (get().folderPull?.folderKey === folderKey) {
      set({ folderPull: null });
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Folder pull failed';
    if (get().folderPull?.folderKey === folderKey) {
      set({
        folderPull: {
          folderKey,
          status: 'error',
          errorMessage,
        },
      });
    }
  }
}
