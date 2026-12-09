import { unzipSync } from 'fflate';
import {
  parseDiskPluginManifest,
  type DiskPluginManifest,
} from '@pixuli/core/plugin-runtime';

/** 推荐扩展名（内容仍是 zip） */
export const PLUGIN_PACKAGE_EXTENSION = '.pixuli-plugin';

/** 导入时一并接受的扩展名 */
export const PLUGIN_PACKAGE_ACCEPT_EXTENSIONS = [
  PLUGIN_PACKAGE_EXTENSION,
  '.zip',
] as const;

export type PluginPackageFile = {
  relativePath: string;
  data: Uint8Array;
};

export type UnpackedPluginPackage = {
  manifest: DiskPluginManifest;
  files: PluginPackageFile[];
};

function normalizeArchivePath(raw: string): string | null {
  if (!raw || raw.endsWith('/') || raw.endsWith('\\')) return null;
  const parts = raw
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter(part => part.length > 0 && part !== '.');
  if (parts.length === 0) return null;
  if (parts.some(part => part === '..')) return null;
  return parts.join('/');
}

/**
 * 若所有条目共享同一顶层目录名（例如 plugin/manifest.json），剥掉该前缀。
 */
export function stripOptionalArchiveRoot(
  paths: string[],
): (path: string) => string {
  if (paths.length === 0) {
    return path => path;
  }
  const tops = new Set(
    paths
      .map(path => path.split('/')[0])
      .filter((part): part is string => !!part),
  );
  if (tops.size !== 1 || !paths.every(path => path.includes('/'))) {
    return path => path;
  }
  const root = [...tops][0]!;
  const prefix = `${root}/`;
  return path => (path.startsWith(prefix) ? path.slice(prefix.length) : path);
}

/**
 * 从已解压的路径表解析插件包（不依赖 zip 库，便于单测）。
 */
export function resolvePluginPackageFromEntries(
  entries: Record<string, Uint8Array>,
): UnpackedPluginPackage {
  const normalized = new Map<string, Uint8Array>();
  for (const [rawPath, data] of Object.entries(entries)) {
    const path = normalizeArchivePath(rawPath);
    if (!path) continue;
    normalized.set(path, data);
  }
  if (normalized.size === 0) {
    throw new Error('plugin package is empty');
  }

  const strip = stripOptionalArchiveRoot([...normalized.keys()]);
  const files = new Map<string, Uint8Array>();
  for (const [path, data] of normalized) {
    const relative = strip(path);
    if (!relative || relative.split('/').includes('..')) {
      throw new Error(`invalid path in plugin package: ${path}`);
    }
    files.set(relative, data);
  }

  const manifestBytes = files.get('manifest.json');
  if (!manifestBytes) {
    throw new Error('manifest.json not found in plugin package');
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(new TextDecoder().decode(manifestBytes));
  } catch {
    throw new Error('manifest.json is not valid JSON');
  }
  const manifest = parseDiskPluginManifest(rawJson);
  const mainPath = manifest.main.replace(/^[/\\]+/, '').replace(/\\/g, '/');
  if (!files.has(mainPath)) {
    throw new Error(`main entry not found: ${manifest.main}`);
  }

  return {
    manifest,
    files: [...files.entries()].map(([relativePath, data]) => ({
      relativePath,
      data,
    })),
  };
}

/** 解压 .pixuli-plugin / .zip 并校验清单与入口 */
export function unpackPluginPackage(bytes: Uint8Array): UnpackedPluginPackage {
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes);
  } catch {
    throw new Error('invalid plugin package: not a zip archive');
  }
  return resolvePluginPackageFromEntries(unzipped);
}

export function isPluginPackageFileName(name: string): boolean {
  const lower = name.toLowerCase();
  return PLUGIN_PACKAGE_ACCEPT_EXTENSIONS.some(ext => lower.endsWith(ext));
}

/** 建议输出文件名：`<id>-<version>.pixuli-plugin` */
export function suggestedPluginPackageFileName(
  manifest: Pick<DiskPluginManifest, 'id' | 'version'>,
): string {
  const id = manifest.id.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const version = manifest.version.replace(/[^a-zA-Z0-9._-]+/g, '-');
  return `${id}-${version}${PLUGIN_PACKAGE_EXTENSION}`;
}
