import { pixuliSafWorkspace } from './safWorkspaceNative';
import { normalizeRelativePath } from './mobileWorkspaceFs';

export const MOBILE_SAF_ROOT_PREFIX = 'mobile-saf://';

export function formatMobileSafRootPath(treeUri: string): string {
  return `${MOBILE_SAF_ROOT_PREFIX}${encodeURIComponent(treeUri)}`;
}

export function parseMobileSafRootPath(rootPath: string): string | null {
  if (!rootPath.startsWith(MOBILE_SAF_ROOT_PREFIX)) {
    return null;
  }
  const encoded = rootPath.slice(MOBILE_SAF_ROOT_PREFIX.length);
  if (!encoded) {
    return null;
  }
  try {
    const uri = decodeURIComponent(encoded).trim();
    return uri.length > 0 ? uri : null;
  } catch {
    return null;
  }
}

export function isMobileSafRootPath(
  rootPath: string | null | undefined,
): boolean {
  return Boolean(rootPath && parseMobileSafRootPath(rootPath));
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function safPickDirectory(): Promise<{
  uri: string;
  displayName: string;
} | null> {
  try {
    return await pixuliSafWorkspace.pickDirectory();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error ?? '');
    if (/cancel/i.test(message)) {
      return null;
    }
    throw error;
  }
}

export async function safHasAccess(treeUri: string): Promise<boolean> {
  const result = await pixuliSafWorkspace.hasAccess({ uri: treeUri });
  return result.granted === true;
}

export async function safGetDisplayName(treeUri: string): Promise<string> {
  const result = await pixuliSafWorkspace.getDisplayName({ uri: treeUri });
  return result.displayName?.trim() || 'folder';
}

export async function safReadFile(
  treeUri: string,
  relativePath: string,
): Promise<Uint8Array> {
  const result = await pixuliSafWorkspace.readFile({
    uri: treeUri,
    path: normalizeRelativePath(relativePath),
  });
  return base64ToUint8Array(String(result.data));
}

export async function safWriteFile(
  treeUri: string,
  relativePath: string,
  data: Uint8Array,
): Promise<void> {
  await pixuliSafWorkspace.writeFile({
    uri: treeUri,
    path: normalizeRelativePath(relativePath),
    data: uint8ArrayToBase64(data),
  });
}

export async function safDeleteFile(
  treeUri: string,
  relativePath: string,
): Promise<void> {
  await pixuliSafWorkspace.deleteFile({
    uri: treeUri,
    path: normalizeRelativePath(relativePath),
  });
}

export async function safCopyFile(
  treeUri: string,
  fromRelativePath: string,
  toRelativePath: string,
): Promise<void> {
  await pixuliSafWorkspace.copyFile({
    uri: treeUri,
    fromPath: normalizeRelativePath(fromRelativePath),
    toPath: normalizeRelativePath(toRelativePath),
  });
}

/** 递归删除目录；不存在视为成功（原生一次调用，避免逐文件 bridge） */
export async function safRemoveDir(
  treeUri: string,
  relativePath: string,
): Promise<void> {
  await pixuliSafWorkspace.removeDir({
    uri: treeUri,
    path: normalizeRelativePath(relativePath),
  });
}

export async function safExists(
  treeUri: string,
  relativePath: string,
): Promise<boolean> {
  const result = await pixuliSafWorkspace.exists({
    uri: treeUri,
    path: normalizeRelativePath(relativePath),
  });
  return result.exists === true;
}

export async function safListFiles(
  treeUri: string,
  relativeDir: string,
  options?: { recursive?: boolean },
): Promise<string[]> {
  const result = await pixuliSafWorkspace.listFiles({
    uri: treeUri,
    path: normalizeRelativePath(relativeDir),
    recursive: options?.recursive === true,
  });
  return [...(result.files ?? [])].map(normalizeRelativePath).sort();
}
