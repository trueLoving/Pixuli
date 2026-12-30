import type {
  RemoteSyncTreeFile,
  StorageProvider,
  StorageProviderSync,
} from '../plugins/types';
import { hasStorageProviderSync } from '../plugins/types';
import {
  appendPushQueue,
  clearFolderDirty,
  getBindingSyncState,
  markFoldersDirty,
  readConflicts,
  readPushQueue,
  updateBindingSyncState,
  writeConflicts,
  writePushQueue,
  type BindingSyncStateRecord,
  type QueuedPushOperation,
} from './syncPersistence';
import {
  applySyncPull,
  assertSyncProvider,
  buildSyncPushItems,
  intentFromEntry,
  mergePushIntent,
  resolveLocalPathForPull,
  type SyncPushIntent,
} from './syncApply';
import { readSyncIgnorePatterns } from './syncIgnore';
import { isSyncExcludedPath, isUserSyncIgnored } from './syncPath';
import { createSyncTimingLog } from './syncTiming';
import {
  buildSyncTreeFromPaths,
  collectAllowedFolderKeys,
  createEmptySyncTree,
  folderKeyAndAncestors,
  folderKeyFromFilePath,
  listDirtyFolderKeys,
  listRemovedFolderKeys,
  normalizeFolderKey,
  parseSyncTree,
  removeFoldersFromTree,
  touchFolderInTree,
  type SyncTreeFile,
} from './syncTree';
import type {
  LocalAssetIndexEntry,
  LocalVault,
  SyncEngine,
  SyncPendingItem,
  SyncPreview,
  SyncProgressEvent,
  SyncPushOperation,
  SyncRunOptions,
  SyncRunResult,
  SyncStatusSummary,
} from './types';
import { nowIso } from './utils';

function reportProgress(
  onProgress: SyncRunOptions['onProgress'] | undefined,
  event: SyncProgressEvent,
): void {
  if (!onProgress) return;
  try {
    onProgress(event);
  } catch {
    // 进度回调失败不阻断同步
  }
}

export interface SyncEngineBinding {
  bindingId: string;
  provider: StorageProvider;
  configRoot?: string;
}

export interface CreateSyncEngineOptions {
  vault: LocalVault;
  getBindings: () => SyncEngineBinding[];
  readFileBytes?: (relativePath: string) => Promise<Uint8Array>;
  fetch?: typeof fetch;
  onEnqueue?: (op: SyncPushOperation) => void | Promise<void>;
}

/**
 * SyncEngine：文件夹协商缓存同步。
 * 先拉 sync-tree 比对 revision；未变跳过；脏夹进目录再拉文件。
 * `.pixuli` 仅本机；远端只写 sync-tree + 各层 manifest。
 */
export function createSyncEngine(options: CreateSyncEngineOptions): SyncEngine {
  const {
    vault,
    getBindings,
    readFileBytes = relativePath => vault.adapter.readFile(relativePath),
    fetch: fetchFn = globalThis.fetch,
    onEnqueue,
  } = options;

  const memoryQueue: SyncPushOperation[] = [];

  const resolveBinding = (bindingId?: string): SyncEngineBinding => {
    const bindings = getBindings();
    if (bindings.length === 0) {
      throw new Error('No sync bindings configured');
    }
    if (bindingId) {
      const found = bindings.find(item => item.bindingId === bindingId);
      if (!found) {
        throw new Error(`Sync binding not found: ${bindingId}`);
      }
      return found;
    }
    return bindings[0];
  };

  const emptyResult = (): SyncRunResult => ({
    pushed: 0,
    pulled: 0,
    conflicts: [],
    errors: [],
  });

  /** 按远端建本地文件夹，但跳过用户已删、尚未推送的文件夹 */
  async function ensureRemoteFoldersLocally(
    bindingId: string,
    folderKeys: string[],
  ): Promise<void> {
    const removed = new Set(await listRemovedLocalFolders(vault, bindingId));
    await ensureLocalFolders(
      vault,
      folderKeys.filter(key => !removed.has(normalizeFolderKey(key))),
    );
  }

  async function pullFolderLayer(
    binding: SyncEngineBinding,
    provider: StorageProvider & StorageProviderSync,
    folderKey: string,
    remoteRevision: string | null,
    layerOptions?: {
      overwriteLocal?: boolean;
      ignorePatterns?: string[];
      remoteFolders?: Record<string, unknown>;
    },
  ): Promise<{
    pulled: number;
    conflicts: SyncRunResult['conflicts'];
    remotePaths: string[];
  }> {
    if (
      folderKey &&
      layerOptions?.remoteFolders &&
      !layerOptions.remoteFolders[folderKey]
    ) {
      const pulled = await removeRemoteDeletedFolder({
        vault,
        bindingId: binding.bindingId,
        folderKey,
        ignorePatterns: layerOptions.ignorePatterns,
      });
      return { pulled, conflicts: [], remotePaths: [] };
    }
    const pullResult = await provider.syncPull({
      pathPrefix: folderKey,
      shallow: true,
    });
    const discovered = [...(pullResult.folderKeys ?? []), folderKey].map(
      normalizeFolderKey,
    );
    await ensureRemoteFoldersLocally(binding.bindingId, discovered);
    const applied = await applySyncPull(
      vault,
      binding.bindingId,
      pullResult,
      provider,
      {
        fetchFn,
        overwriteLocal: layerOptions?.overwriteLocal === true,
        ignorePatterns: layerOptions?.ignorePatterns,
      },
    );
    const remotePaths = pullResult.items
      .filter(item => item.action !== 'delete')
      .map(item => resolveLocalPathForPull(item.remotePath));
    applied.pulled += await removeRemoteMissingFromLayer({
      vault,
      bindingId: binding.bindingId,
      folderKey,
      remotePaths: new Set(remotePaths),
      remoteFolderKeys: new Set(
        (pullResult.folderKeys ?? []).map(normalizeFolderKey),
      ),
      ignorePatterns: layerOptions?.ignorePatterns,
    });
    const stampRevision = remoteRevision ?? pullResult.nextCursor ?? nowIso();
    await clearFolderDirty(
      vault.adapter,
      binding.bindingId,
      folderKey,
      stampRevision,
    );
    const state = await getBindingSyncState(vault.adapter, binding.bindingId);
    const unmarkedChildren = discovered.filter(key => {
      if (!key || key === folderKey) {
        return false;
      }
      const stamp = state.folders[key];
      return !stamp || stamp.dirty || !stamp.revision;
    });
    if (unmarkedChildren.length > 0) {
      await markFoldersDirty(
        vault.adapter,
        binding.bindingId,
        unmarkedChildren,
      );
    }
    return { ...applied, remotePaths };
  }

  async function pullAllDirtyFolders(params: {
    binding: SyncEngineBinding;
    provider: StorageProvider & StorageProviderSync;
    remoteTree: NonNullable<Awaited<ReturnType<typeof fetchRemoteSyncTree>>>;
    dirty: string[];
    result: SyncRunResult;
    ignorePatterns: string[];
    onProgress?: SyncRunOptions['onProgress'];
  }): Promise<void> {
    const {
      binding,
      provider,
      remoteTree,
      dirty,
      result,
      ignorePatterns,
      onProgress,
    } = params;
    const pending = new Set(dirty);
    const pulledKeys = new Set<string>();
    const totalHint = Math.max(dirty.length, 1);
    while (pending.size > 0) {
      const key = [...pending].sort()[0] ?? '';
      pending.delete(key);
      if (pulledKeys.has(key)) {
        continue;
      }
      pulledKeys.add(key);
      reportProgress(onProgress, {
        phase: 'pull',
        currentPath: key || '/',
        completed: pulledKeys.size - 1,
        total: Math.max(totalHint, pulledKeys.size + pending.size),
      });
      const folderRev = remoteTree.folders[key]?.revision ?? null;
      const applied = await pullFolderLayer(binding, provider, key, folderRev, {
        ignorePatterns,
        remoteFolders: remoteTree.folders,
      });
      result.pulled += applied.pulled;
      result.conflicts.push(...applied.conflicts);
      const still = await listDirtyFoldersRemaining(vault, binding.bindingId);
      for (const next of still) {
        if (!pulledKeys.has(next)) {
          pending.add(next);
        }
      }
      reportProgress(onProgress, {
        phase: 'pull',
        currentPath: key || '/',
        completed: pulledKeys.size,
        total: Math.max(totalHint, pulledKeys.size + pending.size),
      });
    }
  }

  async function negotiatePull(
    binding: SyncEngineBinding,
    provider: StorageProvider & StorageProviderSync,
    pathPrefix?: string,
    onProgress?: SyncRunOptions['onProgress'],
    pullMode: SyncRunOptions['pullMode'] = 'lazy',
  ): Promise<SyncRunResult> {
    const result = emptyResult();
    const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);
    const bindingState = await getBindingSyncState(
      vault.adapter,
      binding.bindingId,
    );
    const immediateKey = normalizeFolderKey(pathPrefix ?? '');
    const mode = pullMode ?? 'lazy';

    reportProgress(onProgress, {
      phase: 'negotiate',
      completed: 0,
      total: 0,
    });

    const remoteTree = await fetchRemoteSyncTree(provider);
    if (!remoteTree) {
      reportProgress(onProgress, {
        phase: 'pull',
        completed: 0,
        total: 1,
        currentPath: '',
      });
      const legacy = await legacyFullPull(
        binding,
        provider,
        bindingState,
        result,
        ignorePatterns,
      );
      reportProgress(onProgress, {
        phase: 'pull',
        completed: 1,
        total: 1,
        currentPath: '',
      });
      return legacy;
    }

    const dirty = listDirtyFolderKeys(
      remoteTree,
      bindingState.folders,
      bindingState.treeRevision,
    );

    await ensureRemoteFoldersLocally(
      binding.bindingId,
      Object.keys(remoteTree.folders),
    );

    if (dirty.length === 0) {
      await updateBindingSyncState(vault.adapter, binding.bindingId, {
        cursor: remoteTree.revision,
        treeRevision: remoteTree.revision,
        lastSyncAt: nowIso(),
      });
      return {
        ...result,
        skipped: true,
        dirtyFolders: [],
      };
    }

    await markFoldersDirty(
      vault.adapter,
      binding.bindingId,
      dirty,
      remoteTree.revision,
    );

    const localFiles = await vault.list();
    const pullAllDirty = mode === 'all-dirty' || localFiles.length === 0;
    if (pullAllDirty) {
      await pullAllDirtyFolders({
        binding,
        provider,
        remoteTree,
        dirty,
        result,
        ignorePatterns,
        onProgress,
      });
    } else if (dirty.includes(immediateKey)) {
      reportProgress(onProgress, {
        phase: 'pull',
        currentPath: immediateKey || '/',
        completed: 0,
        total: 1,
      });
      const folderRev = remoteTree.folders[immediateKey]?.revision ?? null;
      const applied = await pullFolderLayer(
        binding,
        provider,
        immediateKey,
        folderRev,
        { ignorePatterns, remoteFolders: remoteTree.folders },
      );
      result.pulled += applied.pulled;
      result.conflicts.push(...applied.conflicts);
      reportProgress(onProgress, {
        phase: 'pull',
        currentPath: immediateKey || '/',
        completed: 1,
        total: 1,
      });
    }

    await updateBindingSyncState(vault.adapter, binding.bindingId, {
      cursor: remoteTree.revision,
      treeRevision: remoteTree.revision,
      lastSyncAt: nowIso(),
    });

    result.dirtyFolders = await listDirtyFoldersRemaining(
      vault,
      binding.bindingId,
    );
    return result;
  }

  async function legacyFullPull(
    binding: SyncEngineBinding,
    provider: StorageProvider & StorageProviderSync,
    bindingState: BindingSyncStateRecord,
    result: SyncRunResult,
    ignorePatterns: string[] = [],
  ): Promise<SyncRunResult> {
    const pullResult = await provider.syncPull({
      since: bindingState.cursor ?? undefined,
    });
    const applied = await applySyncPull(
      vault,
      binding.bindingId,
      pullResult,
      provider,
      { fetchFn, ignorePatterns },
    );
    result.pulled += applied.pulled;
    result.conflicts.push(...applied.conflicts);

    const tree = buildSyncTreeFromPaths(
      pullResult.items.map(item => item.remotePath),
      pullResult.folderKeys ?? [],
    );
    if (typeof provider.writeSyncTree === 'function') {
      try {
        await provider.writeSyncTree(toRemoteTree(tree));
      } catch {
        // 旧仓无写权限时忽略；本地仍记 stamp
      }
    }
    await updateBindingSyncState(vault.adapter, binding.bindingId, {
      cursor: pullResult.nextCursor ?? tree.revision,
      treeRevision: tree.revision,
      lastSyncAt: nowIso(),
      folders: Object.fromEntries(
        Object.entries(tree.folders).map(([key, stamp]) => [
          key,
          { revision: stamp.revision, dirty: false },
        ]),
      ),
    });
    return result;
  }

  async function pushWithTree(
    binding: SyncEngineBinding,
    provider: StorageProvider & StorageProviderSync,
    overwriteRemote: boolean,
    ignorePatterns?: string[],
    onProgress?: SyncRunOptions['onProgress'],
  ): Promise<number> {
    const patterns =
      ignorePatterns ?? (await readSyncIgnorePatterns(vault.adapter));
    const beforeEntries = await vault.list({ includeDeleted: true });
    const pendingFolders = new Set<string>();
    const rememberPending = (relativePath: string) => {
      for (const key of folderKeyAndAncestors(
        folderKeyFromFilePath(relativePath),
      )) {
        pendingFolders.add(key);
      }
    };
    for (const entry of beforeEntries) {
      if (
        intentFromEntry(entry, overwriteRemote, binding.bindingId, {
          ignorePatterns: patterns,
        })
      ) {
        rememberPending(entry.relativePath);
      }
    }
    const queue = await readPushQueue(vault.adapter);
    for (const op of queue) {
      if (!isUserSyncIgnored(op.relativePath, patterns)) {
        rememberPending(op.relativePath);
      }
    }
    for (const op of memoryQueue) {
      if (!isUserSyncIgnored(op.relativePath, patterns)) {
        rememberPending(op.relativePath);
      }
    }

    const removedFolders = await listRemovedLocalFolders(
      vault,
      binding.bindingId,
    );

    if (
      pendingFolders.size === 0 &&
      removedFolders.length === 0 &&
      !overwriteRemote
    ) {
      return 0;
    }

    const pushed = await flushPushQueue(
      vault,
      binding,
      provider,
      readFileBytes,
      memoryQueue,
      { overwriteRemote, ignorePatterns: patterns, onProgress },
    );

    if (pushed === 0 && removedFolders.length === 0 && !overwriteRemote) {
      return 0;
    }

    const at = nowIso();
    let tree = (await fetchRemoteSyncTree(provider)) ?? createEmptySyncTree(at);
    const entries = await vault.list({ includeDeleted: true });
    const localFolders = await vault.listFolders();
    let foldersRemoved = 0;
    if (!overwriteRemote && tree.folders['']) {
      const pruned = removeFoldersFromTree(tree, removedFolders, at);
      tree = pruned.tree;
      foldersRemoved = pruned.removed.length;
    }
    if (overwriteRemote || !tree.folders['']) {
      tree = buildSyncTreeFromPaths(
        entries.filter(e => !e.deletedAt).map(e => e.relativePath),
        localFolders,
        at,
      );
    } else {
      for (const key of pendingFolders) {
        tree = touchFolderInTree(tree, key, at);
      }
      for (const key of localFolders) {
        const normalized = normalizeFolderKey(key);
        if (!tree.folders[normalized]) {
          for (const ancestor of folderKeyAndAncestors(normalized)) {
            pendingFolders.add(ancestor);
          }
          tree = touchFolderInTree(tree, normalized, at);
        }
      }
    }

    if (typeof provider.writeSyncTree === 'function') {
      await provider.writeSyncTree(toRemoteTree(tree));
    }

    const folders: BindingSyncStateRecord['folders'] = {
      ...(await getBindingSyncState(vault.adapter, binding.bindingId)).folders,
    };
    for (const key of removedFolders) {
      delete folders[key];
    }
    for (const [key, stamp] of Object.entries(tree.folders)) {
      if (pendingFolders.has(key) || overwriteRemote || key === '') {
        folders[key] = { revision: stamp.revision, dirty: false };
      }
    }
    await updateBindingSyncState(vault.adapter, binding.bindingId, {
      cursor: tree.revision,
      treeRevision: tree.revision,
      lastSyncAt: at,
      folders,
    });

    return pushed + foldersRemoved;
  }

  return {
    async enqueuePush(op) {
      const patterns = await readSyncIgnorePatterns(vault.adapter);
      if (
        isSyncExcludedPath(op.relativePath) ||
        isUserSyncIgnored(op.relativePath, patterns)
      ) {
        return;
      }
      memoryQueue.push(op);
      await appendPushQueue(vault.adapter, op);
      await onEnqueue?.(op);
    },

    async enqueueRestore(relativePath: string) {
      const patterns = await readSyncIgnorePatterns(vault.adapter);
      const persisted = await readPushQueue(vault.adapter);
      const remaining = persisted.filter(
        op => !(op.type === 'delete' && op.relativePath === relativePath),
      );
      if (remaining.length !== persisted.length) {
        await writePushQueue(vault.adapter, remaining);
      }
      for (let i = memoryQueue.length - 1; i >= 0; i -= 1) {
        const op = memoryQueue[i];
        if (op.type === 'delete' && op.relativePath === relativePath) {
          memoryQueue.splice(i, 1);
        }
      }
      if (
        isSyncExcludedPath(relativePath) ||
        isUserSyncIgnored(relativePath, patterns)
      ) {
        return;
      }
      const op: SyncPushOperation = { type: 'upload', relativePath };
      memoryQueue.push(op);
      await appendPushQueue(vault.adapter, op);
      await onEnqueue?.(op);
    },

    async getStatus(focusBindingId?: string): Promise<SyncStatusSummary> {
      const bindings = getBindings();
      const stateBindings: SyncStatusSummary['bindings'] = {};
      let lastSyncAt: string | null = null;
      const entries = await vault.list({ includeDeleted: true });
      const queue = await readPushQueue(vault.adapter);
      const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);
      const fallbackBindingId = focusBindingId ?? bindings[0]?.bindingId ?? '';

      for (const binding of bindings) {
        const record = await getBindingSyncState(
          vault.adapter,
          binding.bindingId,
        );
        const dirtyFolders = Object.entries(record.folders)
          .filter(([, stamp]) => stamp.dirty)
          .map(([key]) => key)
          .sort();
        const removedFolders = await listRemovedLocalFolders(
          vault,
          binding.bindingId,
        );
        stateBindings[binding.bindingId] = {
          cursor: record.cursor,
          lastSyncAt: record.lastSyncAt,
          pendingPush:
            pendingPathsForBinding(
              entries,
              queue,
              binding.bindingId,
              fallbackBindingId,
              ignorePatterns,
            ).size + removedFolders.length,
          treeRevision: record.treeRevision,
          dirtyFolders,
        };
        if (
          record.lastSyncAt &&
          (!lastSyncAt || record.lastSyncAt > lastSyncAt)
        ) {
          lastSyncAt = record.lastSyncAt;
        }
      }

      const conflicts = await readConflicts(vault.adapter);
      const pendingPush = focusBindingId
        ? (stateBindings[focusBindingId]?.pendingPush ??
          pendingPathsForBinding(
            entries,
            queue,
            focusBindingId,
            focusBindingId,
            ignorePatterns,
          ).size)
        : new Set(
            bindings.flatMap(binding => [
              ...pendingPathsForBinding(
                entries,
                queue,
                binding.bindingId,
                fallbackBindingId,
                ignorePatterns,
              ),
            ]),
          ).size;

      return {
        lastSyncAt,
        pendingPush,
        conflicts: conflicts.length,
        bindings: stateBindings,
      };
    },

    async listDirtyFolders(bindingId?: string): Promise<string[]> {
      const binding = resolveBinding(bindingId);
      const record = await getBindingSyncState(
        vault.adapter,
        binding.bindingId,
      );
      return Object.entries(record.folders)
        .filter(([, stamp]) => stamp.dirty)
        .map(([key]) => key)
        .sort();
    },

    async syncFolder(
      folderPath: string,
      folderOptions?: { bindingId?: string; direction?: 'pull' | 'push' },
    ): Promise<SyncRunResult> {
      const direction = folderOptions?.direction ?? 'pull';
      const binding = resolveBinding(folderOptions?.bindingId);
      const provider = assertSyncProvider(binding.provider);
      const result = emptyResult();
      const folderKey = normalizeFolderKey(folderPath);
      const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);

      if (direction === 'push') {
        try {
          result.pushed += await pushWithTree(
            binding,
            provider,
            false,
            ignorePatterns,
          );
        } catch (error) {
          result.errors.push({
            path: folderKey || 'push',
            message: error instanceof Error ? error.message : 'Push failed',
          });
        }
        return result;
      }

      try {
        const bindingState = await getBindingSyncState(
          vault.adapter,
          binding.bindingId,
        );
        const stamp = bindingState.folders[folderKey];
        if (stamp && !stamp.dirty) {
          return { ...result, skipped: true, dirtyFolders: [] };
        }

        const remoteTree = await fetchRemoteSyncTree(provider);
        const folderRev = remoteTree?.folders[folderKey]?.revision ?? null;
        const applied = await pullFolderLayer(
          binding,
          provider,
          folderKey,
          folderRev,
          { ignorePatterns, remoteFolders: remoteTree?.folders },
        );
        result.pulled += applied.pulled;
        result.conflicts.push(...applied.conflicts);
        if (remoteTree) {
          await updateBindingSyncState(vault.adapter, binding.bindingId, {
            cursor: remoteTree.revision,
            treeRevision: remoteTree.revision,
            lastSyncAt: nowIso(),
          });
        } else {
          await updateBindingSyncState(vault.adapter, binding.bindingId, {
            lastSyncAt: nowIso(),
          });
        }
        result.dirtyFolders = await listDirtyFoldersRemaining(
          vault,
          binding.bindingId,
        );
      } catch (error) {
        result.errors.push({
          path: folderKey || 'pull',
          message: error instanceof Error ? error.message : 'Pull failed',
        });
      }
      return result;
    },

    async preview(previewOptions?: {
      bindingId?: string;
      direction?: SyncRunOptions['direction'];
    }): Promise<SyncPreview> {
      const direction = previewOptions?.direction ?? 'both';
      const binding = resolveBinding(previewOptions?.bindingId);
      const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);
      const conflicts = (await readConflicts(vault.adapter)).length;

      let pendingPush: SyncPendingItem[] = [];
      if (direction === 'push' || direction === 'both') {
        pendingPush = await collectPushPendingItems(
          vault,
          binding,
          memoryQueue,
          { ignorePatterns },
        );
        for (const key of await listRemovedLocalFolders(
          vault,
          binding.bindingId,
        )) {
          pendingPush.push({ relativePath: `${key}/`, action: 'delete' });
        }
      }

      let dirtyFolders: string[] = [];
      let pullFolderEstimate = 0;
      let legacyPull = false;
      if (direction === 'pull' || direction === 'both') {
        const provider = assertSyncProvider(binding.provider);
        const bindingState = await getBindingSyncState(
          vault.adapter,
          binding.bindingId,
        );
        try {
          const remoteTree = await fetchRemoteSyncTree(provider);
          if (!remoteTree) {
            legacyPull = true;
            dirtyFolders = await listDirtyFoldersRemaining(
              vault,
              binding.bindingId,
            );
            pullFolderEstimate = dirtyFolders.length;
          } else {
            dirtyFolders = listDirtyFolderKeys(
              remoteTree,
              bindingState.folders,
              bindingState.treeRevision,
            ).sort();
            pullFolderEstimate = dirtyFolders.length;
          }
        } catch {
          legacyPull = true;
          dirtyFolders = await listDirtyFoldersRemaining(
            vault,
            binding.bindingId,
          );
          pullFolderEstimate = dirtyFolders.length;
        }
      }

      return {
        direction,
        pendingPush,
        dirtyFolders,
        pullFolderEstimate,
        conflicts,
        legacyPull: legacyPull || undefined,
      };
    },

    async run(runOptions?: SyncRunOptions): Promise<SyncRunResult> {
      const direction = runOptions?.direction ?? 'both';
      const binding = resolveBinding(runOptions?.bindingId);
      const provider = assertSyncProvider(binding.provider);
      const result = emptyResult();
      const timing = createSyncTimingLog(`engine.run:${direction}`);
      const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);
      const onProgress = runOptions?.onProgress;
      timing.mark('readIgnore', {
        patterns: ignorePatterns.length,
        adapterKind: vault.adapter.kind,
      });

      if (direction === 'push' || direction === 'both') {
        try {
          reportProgress(onProgress, {
            phase: 'negotiate',
            completed: 0,
            total: 0,
          });
          const remoteTree = await fetchRemoteSyncTree(provider);
          const localState = await getBindingSyncState(
            vault.adapter,
            binding.bindingId,
          );
          timing.mark('pushNegotiate', {
            hasRemoteTree: Boolean(remoteTree),
            localRevision: localState.treeRevision,
            remoteRevision: remoteTree?.revision ?? null,
          });
          if (
            remoteTree &&
            localState.treeRevision &&
            remoteTree.revision !== localState.treeRevision
          ) {
            result.remoteAhead = true;
            result.errors.push({
              path: 'push',
              message: 'Remote has changed since last sync; pull first',
            });
            result.timings = timing.done({ remoteAhead: true }).phases;
            return result;
          }
          result.pushed += await pushWithTree(
            binding,
            provider,
            runOptions?.overwriteRemote === true,
            ignorePatterns,
            onProgress,
          );
          timing.mark('push', { pushed: result.pushed });
        } catch (error) {
          result.errors.push({
            path: 'push',
            message: error instanceof Error ? error.message : 'Push failed',
          });
          timing.mark('pushError');
        }
      }

      if (direction === 'pull' || direction === 'both') {
        try {
          const negotiated = await negotiatePull(
            binding,
            provider,
            runOptions?.pullMode === 'all-dirty'
              ? undefined
              : runOptions?.pathPrefix,
            onProgress,
            runOptions?.pullMode,
          );
          result.pulled += negotiated.pulled;
          result.conflicts.push(...negotiated.conflicts);
          result.dirtyFolders = negotiated.dirtyFolders;
          result.skipped = negotiated.skipped;
          result.errors.push(...negotiated.errors);
          timing.mark('pull', {
            pulled: negotiated.pulled,
            dirtyFolders: negotiated.dirtyFolders?.length ?? 0,
            skipped: Boolean(negotiated.skipped),
            conflicts: negotiated.conflicts.length,
          });
        } catch (error) {
          result.errors.push({
            path: 'pull',
            message: error instanceof Error ? error.message : 'Pull failed',
          });
          timing.mark('pullError');
        }
      }

      if (result.errors.length === 0) {
        await updateBindingSyncState(vault.adapter, binding.bindingId, {
          lastSyncAt: nowIso(),
        });
        timing.mark('updateState');
      }

      result.timings = timing.done({
        pushed: result.pushed,
        pulled: result.pulled,
        errors: result.errors.length,
      }).phases;
      return result;
    },

    async resetToRemote(resetOptions?: {
      bindingId?: string;
    }): Promise<SyncRunResult> {
      const binding = resolveBinding(resetOptions?.bindingId);
      const provider = assertSyncProvider(binding.provider);
      const result = emptyResult();
      result.removed = 0;

      await updateBindingSyncState(vault.adapter, binding.bindingId, {
        cursor: null,
        treeRevision: null,
        folders: {},
      });

      const softDeleted = await vault.list({ includeDeleted: true });
      for (const entry of softDeleted) {
        if (entry.deletedAt) {
          await vault.removeEntry(entry.relativePath);
        }
      }

      const remotePaths = new Set<string>();
      const remoteFolders = new Set<string>();
      const ignorePatterns = await readSyncIgnorePatterns(vault.adapter);

      try {
        const remoteTree = await fetchRemoteSyncTree(provider);
        if (!remoteTree) {
          const pullResult = await provider.syncPull({});
          const applied = await applySyncPull(
            vault,
            binding.bindingId,
            pullResult,
            provider,
            { fetchFn, overwriteLocal: true, ignorePatterns },
          );
          result.pulled += applied.pulled;
          result.conflicts.push(...applied.conflicts);
          for (const item of pullResult.items) {
            if (item.action === 'delete') continue;
            remotePaths.add(resolveLocalPathForPull(item.remotePath));
          }
          for (const key of pullResult.folderKeys ?? []) {
            remoteFolders.add(normalizeFolderKey(key));
          }
          const tree = buildSyncTreeFromPaths(
            pullResult.items.map(item => item.remotePath),
            pullResult.folderKeys ?? [],
          );
          if (typeof provider.writeSyncTree === 'function') {
            try {
              await provider.writeSyncTree(toRemoteTree(tree));
            } catch {
              // 旧仓无写权限时忽略
            }
          }
          await updateBindingSyncState(vault.adapter, binding.bindingId, {
            cursor: pullResult.nextCursor ?? tree.revision,
            treeRevision: tree.revision,
            lastSyncAt: nowIso(),
            folders: Object.fromEntries(
              Object.entries(tree.folders).map(([key, stamp]) => [
                key,
                { revision: stamp.revision, dirty: false },
              ]),
            ),
          });
        } else {
          const dirty = listDirtyFolderKeys(remoteTree, {}, null);
          await ensureLocalFolders(vault, Object.keys(remoteTree.folders));
          for (const key of Object.keys(remoteTree.folders)) {
            remoteFolders.add(normalizeFolderKey(key));
          }
          await markFoldersDirty(
            vault.adapter,
            binding.bindingId,
            dirty.length > 0 ? dirty : Object.keys(remoteTree.folders),
            remoteTree.revision,
          );

          const pending = new Set(
            dirty.length > 0 ? dirty : Object.keys(remoteTree.folders),
          );
          if (pending.size === 0) {
            pending.add('');
          }
          const pulledKeys = new Set<string>();
          while (pending.size > 0) {
            const key = [...pending].sort()[0] ?? '';
            pending.delete(key);
            if (pulledKeys.has(key)) {
              continue;
            }
            pulledKeys.add(key);
            const folderRev = remoteTree.folders[key]?.revision ?? null;
            const applied = await pullFolderLayer(
              binding,
              provider,
              key,
              folderRev,
              {
                overwriteLocal: true,
                ignorePatterns,
                remoteFolders: remoteTree.folders,
              },
            );
            result.pulled += applied.pulled;
            result.conflicts.push(...applied.conflicts);
            for (const path of applied.remotePaths) {
              remotePaths.add(path);
            }
            const still = await listDirtyFoldersRemaining(
              vault,
              binding.bindingId,
            );
            for (const next of still) {
              if (!pulledKeys.has(next)) {
                pending.add(next);
              }
            }
          }

          await updateBindingSyncState(vault.adapter, binding.bindingId, {
            cursor: remoteTree.revision,
            treeRevision: remoteTree.revision,
            lastSyncAt: nowIso(),
          });
        }
      } catch (error) {
        result.errors.push({
          path: 'reset',
          message:
            error instanceof Error ? error.message : 'Reset to remote failed',
        });
        return result;
      }

      const localEntries = await vault.list({ includeDeleted: true });
      for (const entry of localEntries) {
        if (remotePaths.has(entry.relativePath)) {
          continue;
        }
        if (
          entry.remotePath &&
          remotePaths.has(resolveLocalPathForPull(entry.remotePath))
        ) {
          continue;
        }
        await vault.removeEntry(entry.relativePath);
        result.removed = (result.removed ?? 0) + 1;
      }

      const remaining = await vault.list({ includeDeleted: true });
      const foldersNeededByFiles = new Set<string>();
      for (const entry of remaining) {
        const parts = entry.relativePath.replace(/\\/g, '/').split('/');
        let accumulated = '';
        for (let index = 0; index < parts.length - 1; index += 1) {
          const segment = parts[index];
          if (!segment) continue;
          accumulated = accumulated ? `${accumulated}/${segment}` : segment;
          foldersNeededByFiles.add(accumulated);
        }
      }

      const localFolders = await vault.listFolders();
      const extraFolders = localFolders
        .filter(folder => {
          const key = normalizeFolderKey(folder);
          if (remoteFolders.has(key)) return false;
          if (foldersNeededByFiles.has(key)) return false;
          return true;
        })
        .sort((a, b) => b.length - a.length);
      for (const folder of extraFolders) {
        await vault.deleteFolder(folder);
      }

      await writePushQueue(vault.adapter, []);
      memoryQueue.length = 0;
      await writeConflicts(vault.adapter, []);

      result.dirtyFolders = [];
      return result;
    },
  };
}

function isRemoteBackedEntry(
  entry: LocalAssetIndexEntry,
  bindingId: string,
): boolean {
  if (entry.deletedAt) {
    return false;
  }
  if (entry.bindingId && entry.bindingId !== bindingId) {
    return false;
  }
  if (entry.remotePath) {
    return true;
  }
  return entry.syncState === 'synced' && entry.bindingId === bindingId;
}

function isDirectChildFolder(parentKey: string, folderKey: string): boolean {
  const parent = normalizeFolderKey(parentKey);
  const key = normalizeFolderKey(folderKey);
  if (!key || key === parent) {
    return false;
  }
  if (!parent) {
    return !key.includes('/');
  }
  if (!key.startsWith(`${parent}/`)) {
    return false;
  }
  return !key.slice(parent.length + 1).includes('/');
}

async function dropFolderStamps(
  vault: LocalVault,
  bindingId: string,
  folderKeys: string[],
): Promise<void> {
  if (folderKeys.length === 0) {
    return;
  }
  const state = await getBindingSyncState(vault.adapter, bindingId);
  const folders = { ...state.folders };
  let changed = false;
  for (const raw of folderKeys) {
    const key = normalizeFolderKey(raw);
    if (!key) {
      continue;
    }
    for (const stampKey of Object.keys(folders)) {
      if (stampKey === key || stampKey.startsWith(`${key}/`)) {
        delete folders[stampKey];
        changed = true;
      }
    }
  }
  if (changed) {
    await updateBindingSyncState(vault.adapter, bindingId, { folders });
  }
}

/** 浅层列举是该层的完整快照：远端已消失的已同步文件/文件夹要从本机去掉 */
async function removeRemoteMissingFromLayer(options: {
  vault: LocalVault;
  bindingId: string;
  folderKey: string;
  remotePaths: Set<string>;
  remoteFolderKeys: Set<string>;
  ignorePatterns?: string[];
}): Promise<number> {
  const {
    vault,
    bindingId,
    folderKey,
    remotePaths,
    remoteFolderKeys,
    ignorePatterns = [],
  } = options;
  let removed = 0;
  const localFiles = await vault.list({
    pathPrefix: folderKey,
    shallow: true,
  });
  for (const entry of localFiles) {
    if (!isRemoteBackedEntry(entry, bindingId)) {
      continue;
    }
    if (isUserSyncIgnored(entry.relativePath, ignorePatterns)) {
      continue;
    }
    const remoteLocal = entry.remotePath
      ? resolveLocalPathForPull(entry.remotePath)
      : entry.relativePath;
    if (remotePaths.has(entry.relativePath) || remotePaths.has(remoteLocal)) {
      continue;
    }
    await vault.removeEntry(entry.relativePath);
    removed += 1;
  }

  const localFolderKeys = collectAllowedFolderKeys(
    await vault.listFolders(),
    (await vault.list()).map(entry => entry.relativePath),
  );
  const state = await getBindingSyncState(vault.adapter, bindingId);
  const removedFolders: string[] = [];
  for (const key of [...localFolderKeys].sort()) {
    if (!isDirectChildFolder(folderKey, key)) {
      continue;
    }
    if (remoteFolderKeys.has(key)) {
      continue;
    }
    const descendants = await vault.list({ pathPrefix: key });
    const remoteBacked = descendants.filter(entry =>
      isRemoteBackedEntry(entry, bindingId),
    );
    const stamp = state.folders[key];
    if (!stamp?.revision && remoteBacked.length === 0) {
      continue;
    }
    for (const entry of remoteBacked) {
      if (isUserSyncIgnored(entry.relativePath, ignorePatterns)) {
        continue;
      }
      await vault.removeEntry(entry.relativePath);
      removed += 1;
    }
    const remainingFiles = await vault.list({ pathPrefix: key });
    if (remainingFiles.length === 0) {
      const nested = (await vault.listFolders())
        .filter(folder => folder === key || folder.startsWith(`${key}/`))
        .sort((a, b) => b.length - a.length);
      for (const folder of nested) {
        const leftover = await vault.list({ pathPrefix: folder });
        if (leftover.length === 0) {
          await vault.deleteFolder(folder);
        }
      }
    }
    removedFolders.push(key);
  }
  await dropFolderStamps(vault, bindingId, removedFolders);
  return removed;
}

async function removeRemoteDeletedFolder(options: {
  vault: LocalVault;
  bindingId: string;
  folderKey: string;
  ignorePatterns?: string[];
}): Promise<number> {
  const { vault, bindingId, folderKey, ignorePatterns = [] } = options;
  let removed = 0;
  const descendants = await vault.list({ pathPrefix: folderKey });
  for (const entry of descendants) {
    if (!isRemoteBackedEntry(entry, bindingId)) {
      continue;
    }
    if (isUserSyncIgnored(entry.relativePath, ignorePatterns)) {
      continue;
    }
    await vault.removeEntry(entry.relativePath);
    removed += 1;
  }
  const remainingFiles = await vault.list({ pathPrefix: folderKey });
  if (remainingFiles.length === 0) {
    const nested = (await vault.listFolders())
      .filter(
        folder => folder === folderKey || folder.startsWith(`${folderKey}/`),
      )
      .sort((a, b) => b.length - a.length);
    for (const folder of nested) {
      const leftover = await vault.list({ pathPrefix: folder });
      if (leftover.length === 0) {
        await vault.deleteFolder(folder);
      }
    }
  }
  await dropFolderStamps(vault, bindingId, [folderKey]);
  return removed;
}

/** 本机同步过、但已被删除的文件夹（需从远端树移除） */
async function listRemovedLocalFolders(
  vault: LocalVault,
  bindingId: string,
): Promise<string[]> {
  const record = await getBindingSyncState(vault.adapter, bindingId);
  const knownKeys = Object.keys(record.folders);
  if (knownKeys.length <= 1) {
    return [];
  }
  const entries = await vault.list({ includeDeleted: true });
  const allowed = collectAllowedFolderKeys(
    await vault.listFolders(),
    entries.filter(entry => !entry.deletedAt).map(entry => entry.relativePath),
  );
  return listRemovedFolderKeys(knownKeys, allowed);
}

async function fetchRemoteSyncTree(
  provider: StorageProvider & StorageProviderSync,
): Promise<SyncTreeFile | null> {
  if (typeof provider.readSyncTree !== 'function') {
    return null;
  }
  const raw = await provider.readSyncTree();
  return parseSyncTree(raw);
}

function toRemoteTree(tree: SyncTreeFile): RemoteSyncTreeFile {
  return {
    version: 1,
    revision: tree.revision,
    updatedAt: tree.updatedAt,
    folders: tree.folders,
  };
}

async function ensureLocalFolders(
  vault: LocalVault,
  folderKeys: string[],
): Promise<void> {
  const existing = new Set(await vault.listFolders());
  for (const key of folderKeys) {
    const normalized = normalizeFolderKey(key);
    if (!normalized || existing.has(normalized)) {
      continue;
    }
    await vault.createFolder(normalized);
    existing.add(normalized);
  }
}

async function listDirtyFoldersRemaining(
  vault: LocalVault,
  bindingId: string,
): Promise<string[]> {
  const record = await getBindingSyncState(vault.adapter, bindingId);
  return Object.entries(record.folders)
    .filter(([, stamp]) => stamp.dirty)
    .map(([key]) => key)
    .sort();
}

async function collectPushPendingItems(
  vault: LocalVault,
  binding: SyncEngineBinding,
  memoryQueue: SyncPushOperation[],
  options?: { ignorePatterns?: string[]; overwriteRemote?: boolean },
): Promise<SyncPendingItem[]> {
  const ignorePatterns =
    options?.ignorePatterns ?? (await readSyncIgnorePatterns(vault.adapter));
  const overwriteRemote = options?.overwriteRemote === true;
  const entries = await vault.list({ includeDeleted: true });
  const persisted = await readPushQueue(vault.adapter);
  const intents = new Map<string, SyncPushIntent>();
  const pathChangeDeletes = new Map<
    string,
    { localRelativePath: string; remotePath: string }
  >();

  for (const entry of entries) {
    const intent = intentFromEntry(entry, overwriteRemote, binding.bindingId, {
      ignorePatterns,
    });
    if (intent) {
      intents.set(
        entry.relativePath,
        mergePushIntent(intents.get(entry.relativePath), intent),
      );
    }
    const oldRemote = entry.pendingRemoteDelete?.replace(/\\/g, '/');
    if (
      oldRemote &&
      !isSyncExcludedPath(oldRemote) &&
      !isUserSyncIgnored(oldRemote, ignorePatterns)
    ) {
      pathChangeDeletes.set(oldRemote, {
        localRelativePath: entry.relativePath,
        remotePath: oldRemote,
      });
    }
  }

  const queueOps: QueuedPushOperation[] = [
    ...persisted,
    ...memoryQueue.map(op => ({ ...op, enqueuedAt: nowIso() })),
  ];
  for (const op of queueOps) {
    const entry = entries.find(item => item.relativePath === op.relativePath);
    if (queuedBindingId(op, entry, binding.bindingId) !== binding.bindingId) {
      continue;
    }
    if (op.type === 'delete' && !entry && (op.remotePath || op.relativePath)) {
      const remote = (op.remotePath || op.relativePath).replace(/\\/g, '/');
      if (
        !isSyncExcludedPath(remote) &&
        !isUserSyncIgnored(remote, ignorePatterns) &&
        !pathChangeDeletes.has(remote)
      ) {
        const owner = entries.find(item => item.pendingRemoteDelete === remote);
        pathChangeDeletes.set(remote, {
          localRelativePath: owner?.relativePath ?? op.relativePath,
          remotePath: remote,
        });
      }
      continue;
    }
    if (
      !entry ||
      isSyncExcludedPath(entry.relativePath) ||
      isUserSyncIgnored(entry.relativePath, ignorePatterns)
    ) {
      continue;
    }
    const queuedIntent: SyncPushIntent =
      op.type === 'delete'
        ? 'delete'
        : op.type === 'metadata' && !overwriteRemote
          ? 'metadata'
          : 'upload';
    intents.set(
      entry.relativePath,
      mergePushIntent(intents.get(entry.relativePath), queuedIntent),
    );
  }

  const items: SyncPendingItem[] = [];
  for (const del of pathChangeDeletes.values()) {
    const entry = entries.find(
      item => item.relativePath === del.localRelativePath,
    );
    items.push({
      relativePath: del.remotePath,
      action: 'delete',
      size: entry?.size,
      updatedAt: entry?.updatedAt,
    });
  }
  for (const [relativePath, intent] of [...intents.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const entry = entries.find(item => item.relativePath === relativePath);
    if (
      intent === 'delete' &&
      entry?.remotePath &&
      pathChangeDeletes.has(entry.remotePath.replace(/\\/g, '/'))
    ) {
      continue;
    }
    items.push({
      relativePath,
      action: pendingActionFromIntent(intent, entry),
      size: entry?.size,
      updatedAt: entry?.updatedAt,
    });
  }
  return items;
}

function pendingActionFromIntent(
  intent: SyncPushIntent,
  entry: LocalAssetIndexEntry | undefined,
): SyncPendingItem['action'] {
  if (intent === 'delete') return 'delete';
  if (intent === 'metadata') return 'metadata';
  if (entry?.remotePath && entry.syncState === 'synced') return 'update';
  if (entry?.remotePath && entry.bindingId) return 'update';
  return 'upload';
}

async function flushPushQueue(
  vault: LocalVault,
  binding: SyncEngineBinding,
  provider: StorageProvider & StorageProviderSync,
  readFileBytes: (relativePath: string) => Promise<Uint8Array>,
  memoryQueue: SyncPushOperation[],
  options?: {
    overwriteRemote?: boolean;
    ignorePatterns?: string[];
    onProgress?: SyncRunOptions['onProgress'];
  },
): Promise<number> {
  const ignorePatterns =
    options?.ignorePatterns ?? (await readSyncIgnorePatterns(vault.adapter));
  const onProgress = options?.onProgress;
  const persisted = await readPushQueue(vault.adapter);
  const entries = await vault.list({ includeDeleted: true });
  const activeQueue: QueuedPushOperation[] = [];
  const keptQueue: QueuedPushOperation[] = [];
  for (const op of persisted) {
    const entry = entries.find(item => item.relativePath === op.relativePath);
    const owner = queuedBindingId(op, entry, binding.bindingId);
    if (owner === binding.bindingId) {
      activeQueue.push(op);
    } else {
      keptQueue.push({ ...op, bindingId: owner });
    }
  }
  const queue = [...activeQueue];
  for (const op of memoryQueue) {
    const entry = entries.find(item => item.relativePath === op.relativePath);
    const queued = { ...op, enqueuedAt: nowIso() };
    if (
      queuedBindingId(queued, entry, binding.bindingId) === binding.bindingId
    ) {
      queue.push(queued);
    }
  }
  const overwriteRemote = options?.overwriteRemote === true;
  const intents = new Map<string, SyncPushIntent>();

  for (const entry of entries) {
    if (entry.deletedAt && !entry.remotePath) {
      await vault.removeEntry(entry.relativePath);
      continue;
    }
    const intent = intentFromEntry(entry, overwriteRemote, binding.bindingId, {
      ignorePatterns,
    });
    if (!intent) {
      continue;
    }
    intents.set(
      entry.relativePath,
      mergePushIntent(intents.get(entry.relativePath), intent),
    );
  }
  const pathChangeDeletes = new Map<
    string,
    { localRelativePath: string; remotePath: string }
  >();
  for (const entry of entries) {
    const oldRemote = entry.pendingRemoteDelete?.replace(/\\/g, '/');
    if (
      !oldRemote ||
      isSyncExcludedPath(oldRemote) ||
      isUserSyncIgnored(oldRemote, ignorePatterns)
    ) {
      continue;
    }
    pathChangeDeletes.set(oldRemote, {
      localRelativePath: entry.relativePath,
      remotePath: oldRemote,
    });
  }

  for (const op of queue) {
    const entry = await vault.getByPath(op.relativePath);
    if (op.type === 'delete' && !entry && (op.remotePath || op.relativePath)) {
      const remote = (op.remotePath || op.relativePath).replace(/\\/g, '/');
      if (
        !isSyncExcludedPath(remote) &&
        !isUserSyncIgnored(remote, ignorePatterns) &&
        !pathChangeDeletes.has(remote)
      ) {
        // 条目循环已按 pendingRemoteDelete 写入时勿覆盖（队列里可能仍是旧路径）
        const owner = entries.find(item => item.pendingRemoteDelete === remote);
        pathChangeDeletes.set(remote, {
          localRelativePath: owner?.relativePath ?? op.relativePath,
          remotePath: remote,
        });
      }
      continue;
    }
    if (
      !entry ||
      isSyncExcludedPath(entry.relativePath) ||
      isUserSyncIgnored(entry.relativePath, ignorePatterns)
    ) {
      continue;
    }
    if (entry.deletedAt && !entry.remotePath && !entry.pendingRemoteDelete) {
      await vault.removeEntry(op.relativePath);
      continue;
    }
    const queuedIntent: SyncPushIntent =
      op.type === 'delete'
        ? 'delete'
        : op.type === 'metadata' && !overwriteRemote
          ? 'metadata'
          : 'upload';
    intents.set(
      entry.relativePath,
      mergePushIntent(intents.get(entry.relativePath), queuedIntent),
    );
  }

  if (intents.size === 0 && pathChangeDeletes.size === 0) {
    await writePushQueue(vault.adapter, keptQueue);
    memoryQueue.length = 0;
    return 0;
  }

  const built =
    intents.size === 0
      ? []
      : await buildSyncPushItems(
          vault,
          binding.bindingId,
          [...intents.entries()].map(([relativePath, intent]) => ({
            relativePath,
            intent,
          })),
          readFileBytes,
          { ignorePatterns },
        );

  const items: Awaited<ReturnType<typeof buildSyncPushItems>> = [];
  for (const del of pathChangeDeletes.values()) {
    items.push({
      localRelativePath: del.localRelativePath,
      remotePath: del.remotePath,
      action: 'delete',
    });
  }
  for (const item of built) {
    if (item.action === 'delete') {
      const entry = await vault.getByPath(item.localRelativePath);
      if (
        !entry?.deletedAt &&
        !entry?.remotePath &&
        !entry?.pendingRemoteDelete
      ) {
        if (entry) {
          await vault.removeEntry(item.localRelativePath);
        }
        continue;
      }
      // 与 pathChangeDeletes 去重
      if (pathChangeDeletes.has(item.remotePath)) {
        continue;
      }
    }
    items.push(item);
  }

  if (items.length === 0) {
    await writePushQueue(vault.adapter, keptQueue);
    memoryQueue.length = 0;
    return 0;
  }

  const pushTiming = createSyncTimingLog('flushPush');
  reportProgress(onProgress, {
    phase: 'push',
    completed: 0,
    total: items.length,
    currentPath: items[0]?.localRelativePath,
  });

  await provider.syncPush(items);
  pushTiming.mark('remoteSyncPush', { items: items.length });

  let pushed = 0;
  for (const item of items) {
    reportProgress(onProgress, {
      phase: 'push',
      completed: pushed,
      total: items.length,
      currentPath: item.localRelativePath,
    });
    if (item.action === 'delete') {
      const entry = await vault.getByPath(item.localRelativePath);
      if (entry?.deletedAt) {
        await vault.removeEntry(item.localRelativePath);
      } else if (entry?.pendingRemoteDelete === item.remotePath) {
        await vault.updateSyncMeta(item.localRelativePath, {
          pendingRemoteDelete: undefined,
        });
      }
      pushed += 1;
      reportProgress(onProgress, {
        phase: 'push',
        completed: pushed,
        total: items.length,
        currentPath: item.localRelativePath,
      });
      continue;
    }

    await vault.updateSyncMeta(item.localRelativePath, {
      syncState: 'synced',
      remotePath: item.remotePath,
      bindingId: binding.bindingId,
    });
    pushed += 1;
    reportProgress(onProgress, {
      phase: 'push',
      completed: pushed,
      total: items.length,
      currentPath: item.localRelativePath,
    });
  }

  pushTiming.mark('updateLocalMeta', { pushed });
  await writePushQueue(vault.adapter, keptQueue);
  memoryQueue.length = 0;
  pushTiming.done({ items: items.length, pushed });
  return pushed;
}

function queuedBindingId(
  op: QueuedPushOperation,
  entry: LocalAssetIndexEntry | undefined,
  fallbackBindingId: string,
): string {
  return op.bindingId || entry?.bindingId || fallbackBindingId;
}

function pendingPathsForBinding(
  entries: LocalAssetIndexEntry[],
  queue: QueuedPushOperation[],
  bindingId: string,
  fallbackBindingId: string,
  ignorePatterns: string[] = [],
): Set<string> {
  const paths = new Set<string>();
  for (const entry of entries) {
    if (entry.deletedAt && !entry.remotePath) {
      continue;
    }
    if (
      intentFromEntry(entry, false, bindingId, {
        ignorePatterns,
      })
    ) {
      paths.add(entry.relativePath);
    }
  }
  for (const op of queue) {
    if (isUserSyncIgnored(op.relativePath, ignorePatterns)) {
      continue;
    }
    const entry = entries.find(item => item.relativePath === op.relativePath);
    if (queuedBindingId(op, entry, fallbackBindingId) === bindingId) {
      paths.add(op.relativePath);
    }
  }
  return paths;
}

export function providerSupportsSync(
  provider: StorageProvider,
): provider is StorageProvider & StorageProviderSync {
  return hasStorageProviderSync(provider);
}
