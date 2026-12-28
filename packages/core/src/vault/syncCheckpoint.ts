import { WORKSPACE_PATHS } from './paths';
import {
  writeConflicts,
  writePushQueue,
  type BindingSyncStateRecord,
} from './syncPersistence';
import type {
  LocalAssetIndexEntry,
  LocalVault,
  WorkspaceAdapter,
} from './types';
import { createSyncTimingLog, type SyncTimingPhases } from './syncTiming';
import { decodeJson, encodeJson, nowIso } from './utils';

const CHECKPOINT_SCHEMA_VERSION = 1;
/** SAF / Mobile 上串行 IPC 很贵；小并发可重叠等待 */
const CHECKPOINT_COPY_CONCURRENCY = 4;

export interface SyncCheckpointMeta {
  schemaVersion: number;
  createdAt: string;
  bindingId?: string;
  treeRevision: string | null;
  fileCount: number;
  folderCount: number;
}

/** writeLatestSyncCheckpoint 返回值：meta 落盘；phasesMs / clear* 仅诊断用 */
export interface WriteLatestSyncCheckpointResult {
  meta: SyncCheckpointMeta;
  phasesMs: SyncTimingPhases;
  /** 清旧策略；用于确认 Mobile 是否走到一次 rmdir / 增量 prune */
  clearMode: 'removeDir' | 'prune';
  adapterKind: string;
  /** 工作区根标识（如 mobile://… / mobile-saf://…），便于区分沙箱 vs SAF */
  adapterRoot: string | null;
  copied: number;
  skippedUnchanged: number;
}

export interface SyncCheckpointIndexFile {
  schemaVersion: number;
  entries: LocalAssetIndexEntry[];
  folders: string[];
}

export interface CreateSyncCheckpointOptions {
  bindingId?: string;
  treeRevision?: string | null;
}

/** 清空目录：优先一次 removeDir（Mobile 可避免数十秒逐文件 IPC） */
async function clearDirRecursive(
  adapter: WorkspaceAdapter,
  relativeDir: string,
): Promise<void> {
  await adapter.removeDir(relativeDir);
}

function checkpointFilePath(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `${WORKSPACE_PATHS.checkpointLatestFiles}/${normalized}`;
}

function checkpointRelFromStoredPath(storedPath: string): string {
  const prefix = `${WORKSPACE_PATHS.checkpointLatestFiles}/`;
  const normalized = storedPath.replace(/\\/g, '/');
  return normalized.startsWith(prefix)
    ? normalized.slice(prefix.length)
    : normalized;
}

function isUnchangedEntry(
  entry: LocalAssetIndexEntry,
  previous: LocalAssetIndexEntry | undefined,
): boolean {
  if (!previous) return false;
  return (
    previous.id === entry.id &&
    previous.size === entry.size &&
    previous.updatedAt === entry.updatedAt
  );
}

async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  if (items.length === 0) return;
  const limit = Math.max(1, Math.min(concurrency, items.length));
  let next = 0;
  const runners = Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      await worker(items[index]!);
    }
  });
  await Promise.all(runners);
}

async function readPreviousCheckpointIndex(
  adapter: WorkspaceAdapter,
): Promise<SyncCheckpointIndexFile | null> {
  if (!(await adapter.exists(WORKSPACE_PATHS.checkpointLatestIndex))) {
    return null;
  }
  try {
    const raw = await adapter.readFile(WORKSPACE_PATHS.checkpointLatestIndex);
    const parsed = decodeJson<SyncCheckpointIndexFile>(raw);
    if (!parsed || !Array.isArray(parsed.entries)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** 读取最近一次同步检查点元数据；不存在则 null */
export async function readLatestCheckpointMeta(
  adapter: WorkspaceAdapter,
): Promise<SyncCheckpointMeta | null> {
  if (!(await adapter.exists(WORKSPACE_PATHS.checkpointLatestMeta))) {
    return null;
  }
  try {
    const raw = await adapter.readFile(WORKSPACE_PATHS.checkpointLatestMeta);
    const parsed = decodeJson<SyncCheckpointMeta>(raw);
    if (!parsed?.createdAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * 同步成功后写入本地检查点（仅保留 latest）。
 * 增量：未变文件跳过拷贝；仅 prune 孤儿。首次或无旧索引时仍 removeDir 全量拷。
 * 快照当前未删除条目与文件字节，供本机恢复；永不同步远端。
 */
export async function writeLatestSyncCheckpoint(
  vault: LocalVault,
  options?: CreateSyncCheckpointOptions,
): Promise<WriteLatestSyncCheckpointResult> {
  const timing = createSyncTimingLog('checkpoint');
  const adapter = vault.adapter;
  const entries = (await vault.list()).map(entry => ({ ...entry }));
  const folders = await vault.listFolders();
  timing.mark('list', {
    entries: entries.length,
    folders: folders.length,
    adapterKind: adapter.kind,
  });

  const previousIndex = await readPreviousCheckpointIndex(adapter);
  const previousByPath = new Map(
    (previousIndex?.entries ?? []).map(entry => [entry.relativePath, entry]),
  );
  const neededPaths = new Set(entries.map(entry => entry.relativePath));

  let clearMode: 'removeDir' | 'prune' = 'prune';
  let pruned = 0;

  if (!previousIndex) {
    clearMode = 'removeDir';
    await clearDirRecursive(adapter, WORKSPACE_PATHS.checkpointLatest);
  } else {
    // 按旧索引删孤儿；再 list 扫一遍兜住手工残留
    for (const prevPath of previousByPath.keys()) {
      if (neededPaths.has(prevPath)) continue;
      try {
        await adapter.deleteFile(checkpointFilePath(prevPath));
        pruned += 1;
      } catch {
        // 已不存在则忽略
      }
    }
    try {
      const listed = await adapter.listFiles(
        WORKSPACE_PATHS.checkpointLatestFiles,
        { recursive: true },
      );
      for (const stored of listed) {
        const rel = checkpointRelFromStoredPath(stored);
        if (neededPaths.has(rel)) continue;
        try {
          await adapter.deleteFile(stored);
          pruned += 1;
        } catch {
          // ignore
        }
      }
    } catch {
      // files 目录尚不存在
    }
  }

  timing.mark('clearPrevious', {
    clearMode,
    pruned,
    adapterKind: adapter.kind,
    adapterRoot: adapter.getRootPath(),
  });

  let copied = 0;
  let skippedUnchanged = 0;
  let skippedMissing = 0;
  let copiedBytes = 0;

  const toCopy: LocalAssetIndexEntry[] = [];
  for (const entry of entries) {
    if (
      previousIndex &&
      isUnchangedEntry(entry, previousByPath.get(entry.relativePath))
    ) {
      skippedUnchanged += 1;
      continue;
    }
    toCopy.push(entry);
  }

  await runPool(toCopy, CHECKPOINT_COPY_CONCURRENCY, async entry => {
    try {
      await adapter.copyFile(
        entry.relativePath,
        checkpointFilePath(entry.relativePath),
      );
      copied += 1;
      copiedBytes += entry.size;
    } catch {
      // 源缺失或拷贝失败：记 missing，不阻断整次 checkpoint
      skippedMissing += 1;
    }
  });

  timing.mark('copyFiles', {
    copied,
    skippedUnchanged,
    skippedMissing,
    copiedBytes,
    concurrency: CHECKPOINT_COPY_CONCURRENCY,
  });

  const indexFile: SyncCheckpointIndexFile = {
    schemaVersion: CHECKPOINT_SCHEMA_VERSION,
    entries,
    folders,
  };
  await adapter.writeFile(
    WORKSPACE_PATHS.checkpointLatestIndex,
    encodeJson(indexFile),
  );

  const meta: SyncCheckpointMeta = {
    schemaVersion: CHECKPOINT_SCHEMA_VERSION,
    createdAt: nowIso(),
    bindingId: options?.bindingId,
    treeRevision: options?.treeRevision ?? null,
    fileCount: entries.length,
    folderCount: folders.length,
  };
  await adapter.writeFile(
    WORKSPACE_PATHS.checkpointLatestMeta,
    encodeJson(meta),
  );
  timing.mark('writeMeta');
  const { phases: phasesMs } = timing.done({
    fileCount: meta.fileCount,
    folderCount: meta.folderCount,
    copied,
    skippedUnchanged,
    copiedBytes,
    clearMode,
  });
  return {
    meta,
    phasesMs,
    clearMode,
    adapterKind: adapter.kind,
    adapterRoot: adapter.getRootPath(),
    copied,
    skippedUnchanged,
  };
}

export interface RestoreCheckpointResult {
  restored: number;
  removed: number;
}

/**
 * 将工作区恢复为最近一次同步检查点（整库时间点）。
 * 覆盖/补回检查点内文件，删除检查点之后的仅本地新增，并清空推送队列。
 */
export async function restoreLatestSyncCheckpoint(
  vault: LocalVault,
): Promise<RestoreCheckpointResult> {
  const adapter = vault.adapter;
  if (!(await adapter.exists(WORKSPACE_PATHS.checkpointLatestIndex))) {
    throw new Error('No local sync checkpoint');
  }

  const indexRaw = await adapter.readFile(
    WORKSPACE_PATHS.checkpointLatestIndex,
  );
  const snapshot = decodeJson<SyncCheckpointIndexFile>(indexRaw);
  const checkpointEntries = snapshot.entries ?? [];
  const checkpointFolders = snapshot.folders ?? [];
  const checkpointPaths = new Set(
    checkpointEntries.map(entry => entry.relativePath),
  );

  let removed = 0;
  const current = await vault.list({ includeDeleted: true });
  for (const entry of current) {
    if (checkpointPaths.has(entry.relativePath)) {
      continue;
    }
    await vault.removeEntry(entry.relativePath);
    removed += 1;
  }

  let restored = 0;
  for (const entry of checkpointEntries) {
    const blobPath = checkpointFilePath(entry.relativePath);
    if (!(await adapter.exists(blobPath))) {
      continue;
    }
    const bytes = await adapter.readFile(blobPath);
    await adapter.writeFile(entry.relativePath, bytes);
    await vault.importFile(entry.relativePath, entry.relativePath, {
      ...entry,
      syncState: 'synced',
      deletedAt: undefined,
    });
    restored += 1;
  }

  const existingFolders = new Set(await vault.listFolders());
  for (const folder of checkpointFolders) {
    if (!folder || existingFolders.has(folder)) continue;
    await vault.createFolder(folder);
    existingFolders.add(folder);
  }

  const remainingFolders = await vault.listFolders();
  const needed = new Set(checkpointFolders);
  for (const entry of checkpointEntries) {
    const parts = entry.relativePath.replace(/\\/g, '/').split('/');
    let accumulated = '';
    for (let index = 0; index < parts.length - 1; index += 1) {
      const segment = parts[index];
      if (!segment) continue;
      accumulated = accumulated ? `${accumulated}/${segment}` : segment;
      needed.add(accumulated);
    }
  }
  for (const folder of [...remainingFolders].sort(
    (a, b) => b.length - a.length,
  )) {
    if (needed.has(folder)) continue;
    await vault.deleteFolder(folder);
  }

  await writePushQueue(adapter, []);
  await writeConflicts(adapter, []);

  return { restored, removed };
}

export async function deleteLatestSyncCheckpoint(
  adapter: WorkspaceAdapter,
): Promise<void> {
  await clearDirRecursive(adapter, WORKSPACE_PATHS.checkpointLatest);
}

/** 供同步成功后写入检查点时带上 treeRevision */
export function treeRevisionFromBindingState(
  state: BindingSyncStateRecord | null | undefined,
): string | null {
  return state?.treeRevision ?? state?.cursor ?? null;
}
