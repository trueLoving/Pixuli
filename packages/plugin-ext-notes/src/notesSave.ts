import type { LocalVault } from '@pixuli/core/vault';
import {
  copyNotePath,
  fileDisplayName,
  parentDirOfPath,
  sanitizeAssetDisplayName,
} from './helpers';

export type NoteSaveSnapshot = {
  path: string;
  body: string;
  baseline: string;
  title: string;
  nameBaseline: string;
  vault: LocalVault;
  /** 先前因磁盘被外部修改而另存的副本；后续修改继续写入该副本 */
  conflictCopyPath: string | null;
};

export type NoteSaveResult = {
  status: 'unchanged' | 'saved' | 'conflict-copy' | 'failed';
  path: string;
  conflictCopyPath: string | null;
  error?: string;
};

function decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function desiredFileName(snapshot: NoteSaveSnapshot): string {
  const nextName =
    sanitizeAssetDisplayName(snapshot.title) || fileDisplayName(snapshot.path);
  const currentBase = fileDisplayName(snapshot.path);
  const extMatch = /\.[^./]+$/.exec(currentBase);
  const ext = extMatch?.[0] ?? '';
  if (ext && !nextName.toLowerCase().endsWith(ext.toLowerCase())) {
    return `${nextName}${ext}`;
  }
  return nextName;
}

async function writeConflictCopy(
  snapshot: NoteSaveSnapshot,
  suffix: string,
): Promise<string> {
  const { vault } = snapshot;
  if (snapshot.conflictCopyPath) {
    const existing = await vault.getByPath(snapshot.conflictCopyPath);
    if (existing && !existing.deletedAt) {
      await vault.writeContent(
        snapshot.conflictCopyPath,
        new TextEncoder().encode(snapshot.body),
      );
      return snapshot.conflictCopyPath;
    }
  }

  const entries = await vault.list();
  const existingPaths = entries
    .filter(entry => !entry.deletedAt)
    .map(entry => entry.relativePath);
  const copyPath = copyNotePath(snapshot.path, existingPaths, {
    targetDir: parentDirOfPath(snapshot.path),
    copySuffix: suffix,
  });
  const diskName = fileDisplayName(copyPath);
  const file = new File([snapshot.body], diskName, {
    type: 'text/markdown',
  });
  await vault.importFile(file, copyPath, {
    name: diskName,
    mimeType: 'text/markdown',
    syncState: 'local-only',
  });
  return copyPath;
}

/**
 * 把一份笔记快照写入它所属的工作区。
 * 磁盘内容若已不同于打开或上次保存时的内容，则把当前草稿另存为副本，保留磁盘上的外部修改。
 */
export async function saveNoteSnapshot(
  snapshot: NoteSaveSnapshot,
  conflictSuffix: string,
): Promise<NoteSaveResult> {
  const contentDirty = snapshot.body !== snapshot.baseline;
  const nextName = desiredFileName(snapshot);
  const nameDirty =
    sanitizeAssetDisplayName(snapshot.title) !== snapshot.nameBaseline &&
    nextName !== fileDisplayName(snapshot.path);

  if (snapshot.conflictCopyPath && (contentDirty || nameDirty)) {
    try {
      const copyPath = await writeConflictCopy(snapshot, conflictSuffix);
      return {
        status: 'conflict-copy',
        path: snapshot.path,
        conflictCopyPath: copyPath,
      };
    } catch (err) {
      return {
        status: 'failed',
        path: snapshot.path,
        conflictCopyPath: snapshot.conflictCopyPath,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  if (!contentDirty && !nameDirty) {
    return {
      status: 'unchanged',
      path: snapshot.path,
      conflictCopyPath: snapshot.conflictCopyPath,
    };
  }

  try {
    const entry = await snapshot.vault.getByPath(snapshot.path);
    let disk: string | null = null;
    if (entry && !entry.deletedAt) {
      try {
        disk = decode(await snapshot.vault.adapter.readFile(snapshot.path));
      } catch {
        disk = null;
      }
    }

    const externallyChanged =
      disk === null || (disk !== snapshot.baseline && disk !== snapshot.body);

    if (externallyChanged && (contentDirty || nameDirty)) {
      const copyPath = await writeConflictCopy(snapshot, conflictSuffix);
      return {
        status: 'conflict-copy',
        path: snapshot.path,
        conflictCopyPath: copyPath,
      };
    }

    let livePath = snapshot.path;
    if (contentDirty && disk !== snapshot.body) {
      await snapshot.vault.writeContent(
        livePath,
        new TextEncoder().encode(snapshot.body),
      );
    }
    if (nameDirty && disk !== null) {
      const renamed = await snapshot.vault.renameFile(livePath, nextName);
      livePath = renamed.relativePath;
    }
    return {
      status: 'saved',
      path: livePath,
      conflictCopyPath: null,
    };
  } catch (err) {
    return {
      status: 'failed',
      path: snapshot.path,
      conflictCopyPath: snapshot.conflictCopyPath,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
