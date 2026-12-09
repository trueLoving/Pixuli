import { guessMimeType } from '../utils/mime';
import type { LocalAssetIndexEntry } from './types';

export {
  guessMimeType,
  isRasterImagePath,
  isImageFilePath,
} from '../utils/mime';

const TEXT_ENCODER = new TextEncoder();

export function stablePathId(relativePath: string): string {
  const normalized = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
    hash |= 0;
  }
  return `img_${Math.abs(hash).toString(36)}`;
}

export function basename(relativePath: string): string {
  const parts = relativePath.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || relativePath;
}

export function parentDir(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/').replace(/\/+$/, '');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

export function sanitizeFileName(name: string): string {
  return name
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/^\.+/, '')
    .trim();
}

/** 同目录下生成不冲突的相对路径（`name.ext` / `name-2.ext`） */
export function allocateUniqueRelativePath(
  dir: string,
  fileName: string,
  taken: Set<string>,
): string {
  const safe = sanitizeFileName(fileName) || 'file';
  const join = (name: string) => (dir ? `${dir}/${name}` : name);
  const first = join(safe);
  if (!taken.has(first)) {
    return first;
  }
  const dot = safe.lastIndexOf('.');
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : '';
  let index = 2;
  let candidate = join(`${stem}-${index}${ext}`);
  while (taken.has(candidate)) {
    index += 1;
    candidate = join(`${stem}-${index}${ext}`);
  }
  return candidate;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function encodeJson(value: unknown): Uint8Array {
  return TEXT_ENCODER.encode(JSON.stringify(value, null, 2));
}

export function decodeJson<T>(data: Uint8Array): T {
  return JSON.parse(new TextDecoder().decode(data)) as T;
}

export function createIndexEntry(
  relativePath: string,
  size: number,
  meta?: Partial<LocalAssetIndexEntry>,
): LocalAssetIndexEntry {
  const name = meta?.name ?? basename(relativePath);
  const timestamp = nowIso();
  return {
    id: meta?.id ?? stablePathId(relativePath),
    relativePath,
    name,
    size,
    width: meta?.width ?? 0,
    height: meta?.height ?? 0,
    mimeType: meta?.mimeType ?? guessMimeType(name),
    tags: meta?.tags ?? [],
    description: meta?.description,
    createdAt: meta?.createdAt ?? timestamp,
    updatedAt: meta?.updatedAt ?? timestamp,
    deletedAt: meta?.deletedAt,
    bindingId: meta?.bindingId,
    remotePath: meta?.remotePath,
    syncState: meta?.syncState ?? 'local-only',
    captureMetadata: meta?.captureMetadata,
  };
}

/** 工作区可入库的文件（忽略点文件）；类型由 Kind / MIME 另判。 */
export function isIngestibleFilePath(relativePath: string): boolean {
  const name = basename(relativePath);
  if (!name || name.startsWith('.')) {
    return false;
  }
  return true;
}
