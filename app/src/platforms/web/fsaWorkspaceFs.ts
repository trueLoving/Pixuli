import { normalizeRelativePath } from './opfsWorkspaceFs';

const FSA_ROOT_PREFIX = 'fsa://';
const FSA_DB_NAME = 'pixuli-workspace-fsa';
const FSA_STORE = 'handles';
const FSA_DB_VERSION = 1;

export function formatFsaRootPath(workspaceId: string): string {
  return `${FSA_ROOT_PREFIX}${workspaceId}`;
}

export function parseFsaRootPath(rootPath: string): string | null {
  if (!rootPath.startsWith(FSA_ROOT_PREFIX)) {
    return null;
  }
  const id = rootPath.slice(FSA_ROOT_PREFIX.length).trim();
  return id.length > 0 ? id : null;
}

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showDirectoryPicker === 'function'
  );
}

function openFsaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(FSA_DB_NAME, FSA_DB_VERSION);
    request.onerror = () =>
      reject(request.error ?? new Error('IDB open failed'));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FSA_STORE)) {
        db.createObjectStore(FSA_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export async function storeFsaDirectoryHandle(
  workspaceId: string,
  handle: FileSystemDirectoryHandle,
): Promise<void> {
  const db = await openFsaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FSA_STORE, 'readwrite');
    tx.objectStore(FSA_STORE).put(handle, workspaceId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IDB put failed'));
  });
  db.close();
}

export async function deleteFsaDirectoryHandle(
  workspaceId: string,
): Promise<void> {
  const db = await openFsaDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FSA_STORE, 'readwrite');
    tx.objectStore(FSA_STORE).delete(workspaceId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IDB delete failed'));
  });
  db.close();
}

export async function loadFsaDirectoryHandle(
  workspaceId: string,
): Promise<FileSystemDirectoryHandle | null> {
  const db = await openFsaDb();
  const handle = await new Promise<FileSystemDirectoryHandle | null>(
    (resolve, reject) => {
      const tx = db.transaction(FSA_STORE, 'readonly');
      const req = tx.objectStore(FSA_STORE).get(workspaceId);
      req.onsuccess = () =>
        resolve((req.result as FileSystemDirectoryHandle | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IDB get failed'));
    },
  );
  db.close();
  return handle;
}

const FSA_PERMISSION_TIMEOUT_MS = 2500;

export type EnsureFsaPermissionOptions = {
  /**
   * 仅用户手势路径开启。自动恢复只 query：无手势 request 会失败，
   * 且部分 Chrome 版本对失效句柄的 query/request 会永不 settle。
   */
  allowRequest?: boolean;
  timeoutMs?: number;
};

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);
    promise.then(
      value => {
        window.clearTimeout(timer);
        resolve(value);
      },
      error => {
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function ensureFsaPermission(
  handle: FileSystemDirectoryHandle,
  options?: EnsureFsaPermissionOptions,
): Promise<boolean> {
  const mode = { mode: 'readwrite' as const };
  const timeoutMs = options?.timeoutMs ?? FSA_PERMISSION_TIMEOUT_MS;
  const allowRequest = options?.allowRequest === true;

  try {
    const state = await withTimeout(
      handle.queryPermission(mode),
      timeoutMs,
      'Folder permission query timed out',
    );
    if (state === 'granted') {
      return true;
    }
    if (!allowRequest) {
      return false;
    }
    const next = await withTimeout(
      handle.requestPermission(mode),
      timeoutMs,
      'Folder permission request timed out',
    );
    return next === 'granted';
  } catch {
    return false;
  }
}

async function resolveParentInDir(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  create: boolean,
): Promise<{ dir: FileSystemDirectoryHandle; name: string }> {
  const normalized = normalizeRelativePath(relativePath);
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0) {
    throw new Error('Invalid file path');
  }
  const fileName = parts.pop()!;
  let dir = root;
  for (const segment of parts) {
    dir = await dir.getDirectoryHandle(segment, { create });
  }
  return { dir, name: fileName };
}

async function walkDirectory(
  dir: FileSystemDirectoryHandle,
  currentRel: string,
  recursive: boolean,
  results: string[],
): Promise<void> {
  for await (const [name, handle] of dir.entries()) {
    const rel = currentRel ? `${currentRel}/${name}` : name;
    if (handle.kind === 'file') {
      results.push(rel);
      continue;
    }
    if (handle.kind === 'directory') {
      if (recursive) {
        await walkDirectory(
          handle as FileSystemDirectoryHandle,
          rel,
          true,
          results,
        );
      } else {
        results.push(rel);
      }
    }
  }
}

export async function fsaEnsureWorkspace(
  root: FileSystemDirectoryHandle,
): Promise<void> {
  await root.getDirectoryHandle('images', { create: true });
  await root.getDirectoryHandle('.pixuli', { create: true });
}

export async function fsaWriteFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  data: Uint8Array,
): Promise<void> {
  const { dir, name } = await resolveParentInDir(root, relativePath, true);
  const handle = await dir.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(data as BufferSource);
  await writable.close();
}

export async function fsaReadFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<Uint8Array> {
  const { dir, name } = await resolveParentInDir(root, relativePath, false);
  const handle = await dir.getFileHandle(name);
  const file = await handle.getFile();
  return new Uint8Array(await file.arrayBuffer());
}

export async function fsaDeleteFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<void> {
  const { dir, name } = await resolveParentInDir(root, relativePath, false);
  await dir.removeEntry(name);
}

/** 递归删除目录；不存在视为成功 */
export async function fsaRemoveDir(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<void> {
  try {
    const { dir, name } = await resolveParentInDir(root, relativePath, false);
    await dir.removeEntry(name, { recursive: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error ?? '');
    if (!/not found|notfound|no such|does not exist/i.test(message)) {
      throw error;
    }
  }
}

export async function fsaExists(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<boolean> {
  try {
    const { dir, name } = await resolveParentInDir(root, relativePath, false);
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

export async function fsaListFiles(
  root: FileSystemDirectoryHandle,
  relativeDir: string,
  recursive: boolean,
): Promise<string[]> {
  const normalizedDir = normalizeRelativePath(relativeDir);

  let targetDir: FileSystemDirectoryHandle;
  let baseRel: string;

  if (!normalizedDir) {
    targetDir = root;
    baseRel = '';
  } else {
    try {
      targetDir = await root.getDirectoryHandle(normalizedDir, {
        create: false,
      });
      baseRel = normalizedDir.replace(/\/$/, '');
    } catch {
      return [];
    }
  }

  const results: string[] = [];
  await walkDirectory(targetDir, baseRel, recursive, results);
  return results.sort();
}

function deriveDirectoryFromFilePath(
  filePath: string,
  fileName: string,
): string | null {
  const normalized = filePath.replace(/\\/g, '/');
  const suffix = `/${fileName}`;
  if (normalized.endsWith(suffix)) {
    return normalized.slice(0, -suffix.length);
  }
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash > 0) {
    return normalized.slice(0, lastSlash);
  }
  return null;
}

/** 尝试从 FSA 目录内文件推断本机绝对路径（浏览器通常不可用；Electron 等环境可能有效） */
export async function resolveFsaAbsolutePath(
  workspaceId: string,
): Promise<string | null> {
  const handle = await loadFsaDirectoryHandle(workspaceId);
  if (!handle) {
    return null;
  }

  try {
    for await (const [name, entry] of handle.entries()) {
      if (entry.kind !== 'file') {
        continue;
      }
      const file = await (entry as FileSystemFileHandle).getFile();
      const filePath = (file as File & { path?: string }).path;
      if (typeof filePath === 'string' && filePath.trim().length > 0) {
        return deriveDirectoryFromFilePath(filePath, name);
      }
      break;
    }
  } catch {
    // ignore probe errors
  }

  return null;
}

export async function pickFsaDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!isFileSystemAccessSupported()) {
    return null;
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    const granted = await ensureFsaPermission(handle, { allowRequest: true });
    return granted ? handle : null;
  } catch {
    return null;
  }
}
