import type { AssetItem, AssetUploadData } from '@pixuli/core/types';
import type { LibraryListScope } from '@/features/library/libraryListScope';
import {
  readDefaultLibraryListScope,
  toLocalListOptions,
} from '@/features/library/libraryListScope';
import {
  mapEntriesToAssetItems,
  pruneLocalPreviewCache,
} from '@/features/workspace/localAssetMapper';
import {
  enqueuePendingPushForFolder,
  importAssetToLocalVault,
} from '@/features/workspace/workspaceLocalFs';
import { refreshAndPersistRootDisplayPath } from '@/features/workspace/workspaceSetupService';
import {
  getWorkspaceSyncEngine,
  getWorkspaceVault,
  resolveSelectedProvider,
} from '@/features/workspace/workspaceRuntime';
import type {
  WorkspaceStoreGet,
  WorkspaceStoreSet,
} from '@/features/workspace/workspaceStoreTypes';
import type { SyncRunOutcome } from './syncOutcome';

export async function refreshRootDisplayPath(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  await refreshAndPersistRootDisplayPath(get().rootPath, rootDisplayPath =>
    set({ rootDisplayPath }),
  );
}

export async function refreshLocalAssets(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  options?: LibraryListScope,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }

  const scope = {
    ...readDefaultLibraryListScope(),
    ...options,
  };
  const quiet = scope.quiet === true;
  if (!quiet) {
    set({ loading: true, error: null });
  }
  try {
    const vault = getWorkspaceVault();
    const allEntries = await vault.list();
    const indexPaths = allEntries.map(entry => entry.relativePath);
    const page = await vault.listPage(toLocalListOptions(scope));
    const provider = resolveSelectedProvider();
    const assets = await mapEntriesToAssetItems(page.entries, provider, {
      deferPreview: true,
    });
    pruneLocalPreviewCache(
      assets.flatMap(asset => (asset.localPath ? [asset.localPath] : [])),
    );
    const localFolders = await vault.listFolders();
    set({
      localAssets: assets,
      scopedTotal: page.total,
      indexPaths,
      localFolders,
      loading: false,
    });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '加载本地图片失败',
    });
  }
}

export async function refreshLocalFolders(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  try {
    const localFolders = await getWorkspaceVault().listFolders();
    set({ localFolders });
  } catch (error) {
    set({
      error: error instanceof Error ? error.message : '加载文件夹失败',
    });
  }
}

export async function createLocalFolder(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativeDir: string,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    await getWorkspaceVault().createFolder(relativeDir);
    await get().refreshLocalFolders();
    set({ loading: false, syncMessage: '已新建文件夹（仅本机）' });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '新建文件夹失败',
    });
  }
}

export async function renameLocalFolder(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  fromDir: string,
  toDir: string,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    const moved = await getWorkspaceVault().renameFolder(fromDir, toDir);
    void moved;
    await enqueuePendingPushForFolder(getWorkspaceVault(), toDir, 'upload');
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({ loading: false, syncMessage: '已重命名文件夹（仅本机）' });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '重命名文件夹失败',
    });
  }
}

export async function deleteLocalFolder(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativeDir: string,
): Promise<number> {
  if (get().mode !== 'local') {
    return 0;
  }
  set({ loading: true, error: null });
  try {
    const count = await getWorkspaceVault().deleteFolder(relativeDir);
    await enqueuePendingPushForFolder(
      getWorkspaceVault(),
      relativeDir,
      'delete',
    );
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({ loading: false, syncMessage: '已删除文件夹（仅本机）' });
    return count;
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '删除文件夹失败',
    });
    return 0;
  }
}

export async function moveLocalFile(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativePath: string,
  targetDir: string,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    const entry = await getWorkspaceVault().moveFile(relativePath, targetDir);
    const sync = getWorkspaceSyncEngine();
    await sync.enqueuePush({
      type: 'upload',
      relativePath: entry.relativePath,
    });
    if (entry.pendingRemoteDelete) {
      await sync.enqueuePush({
        type: 'delete',
        relativePath: entry.pendingRemoteDelete,
        remotePath: entry.pendingRemoteDelete,
      });
    }
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({ loading: false, syncMessage: '已移动文件（仅本机）' });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '移动文件失败',
    });
  }
}

export async function moveLocalFiles(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativePaths: string[],
  targetDir: string,
): Promise<number> {
  if (get().mode !== 'local') {
    return 0;
  }
  set({ loading: true, error: null });
  let moved = 0;
  try {
    const vault = getWorkspaceVault();
    const sync = getWorkspaceSyncEngine();
    for (const relativePath of relativePaths) {
      const entry = await vault.moveFile(relativePath, targetDir);
      if (entry.relativePath !== relativePath) {
        await sync.enqueuePush({
          type: 'upload',
          relativePath: entry.relativePath,
        });
        if (entry.pendingRemoteDelete) {
          await sync.enqueuePush({
            type: 'delete',
            relativePath: entry.pendingRemoteDelete,
            remotePath: entry.pendingRemoteDelete,
          });
        }
        moved += 1;
      }
    }
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({
      loading: false,
      syncMessage: `已移动 ${moved} 个文件（仅本机）`,
    });
    return moved;
  } catch (error) {
    try {
      await get().refreshLocalAssets();
    } catch {
      // 刷新失败不掩盖移动错误
    }
    set({
      loading: false,
      error: error instanceof Error ? error.message : '移动文件失败',
    });
    return moved;
  }
}

export async function scanWorkspace(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    const added = await getWorkspaceVault().scan();
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    const outcome: SyncRunOutcome =
      added > 0
        ? {
            kind: 'success',
            parts: [{ key: 'workspace.rescanAdded', params: { count: added } }],
          }
        : { kind: 'info', parts: [{ key: 'workspace.rescanUpToDate' }] };
    set({
      loading: false,
      syncOutcome: outcome,
      syncMessage: null,
    });
  } catch (error) {
    set({
      loading: false,
      syncOutcome: {
        kind: 'error',
        parts: [{ key: 'workspace.rescanFailed' }],
        rawMessage: error instanceof Error ? error.message : undefined,
      },
    });
  }
}

export async function importLocalAsset(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  uploadData: AssetUploadData,
): Promise<AssetItem | null> {
  if (get().mode !== 'local') {
    set({ error: '请先选择本地工作区' });
    return null;
  }

  set({ error: null });
  try {
    const targetPath = await importAssetToLocalVault(uploadData);
    await get().refreshLocalAssets({ quiet: true });
    await get().refreshSyncStatus();
    set({ syncMessage: '已保存到本地工作区' });
    return (
      get().localAssets.find(asset => asset.localPath === targetPath) ?? null
    );
  } catch (error) {
    set({
      error: error instanceof Error ? error.message : '保存到本地工作区失败',
    });
    throw error;
  }
}

export async function updateLocalMetadata(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativePath: string,
  patch: { name?: string; tags?: string[]; description?: string },
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    const vault = getWorkspaceVault();
    const sync = getWorkspaceSyncEngine();
    let path = relativePath;
    const entry = await vault.getByPath(path);
    if (!entry) {
      throw new Error(`文件不存在: ${path}`);
    }

    // 改名 = 真重命名（磁盘 basename）；与标签/描述分离
    if (patch.name !== undefined) {
      const currentBase = entry.relativePath.includes('/')
        ? entry.relativePath.slice(entry.relativePath.lastIndexOf('/') + 1)
        : entry.relativePath;
      const nextName = patch.name.trim();
      if (nextName && nextName !== currentBase) {
        const renamed = await vault.renameFile(path, nextName);
        path = renamed.relativePath;
        await sync.enqueuePush({
          type: 'upload',
          relativePath: path,
        });
        if (renamed.pendingRemoteDelete) {
          await sync.enqueuePush({
            type: 'delete',
            relativePath: renamed.pendingRemoteDelete,
            remotePath: renamed.pendingRemoteDelete,
          });
        }
      }
    }

    const metaPatch: { tags?: string[]; description?: string } = {};
    if (patch.tags !== undefined) metaPatch.tags = patch.tags;
    if (patch.description !== undefined) {
      metaPatch.description = patch.description;
    }
    if (Object.keys(metaPatch).length > 0) {
      await vault.updateMetadata(path, metaPatch);
      await sync.enqueuePush({
        type: 'metadata',
        relativePath: path,
      });
    }

    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({ loading: false });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '更新元数据失败',
    });
    throw error;
  }
}

export async function softDeleteLocal(
  get: WorkspaceStoreGet,
  set: WorkspaceStoreSet,
  relativePath: string,
): Promise<void> {
  if (get().mode !== 'local') {
    return;
  }
  set({ loading: true, error: null });
  try {
    await getWorkspaceVault().softDelete(relativePath);
    await getWorkspaceSyncEngine().enqueuePush({
      type: 'delete',
      relativePath,
    });
    await get().refreshLocalAssets();
    await get().refreshSyncStatus();
    set({ loading: false });
  } catch (error) {
    set({
      loading: false,
      error: error instanceof Error ? error.message : '删除失败',
    });
  }
}
