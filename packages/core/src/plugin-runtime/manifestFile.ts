import type { PluginPlatform } from './app';
import type { PluginCapabilityKind } from './types';

/** 磁盘插件清单（可发现、不必执行 JS） */
export interface DiskPluginManifest {
  id: string;
  name: string;
  version: string;
  main: string;
  capabilities: PluginCapabilityKind[];
  /** 缺省或空 = 全平台；加载时仍以入口 manifest.platforms 为准 */
  platforms?: PluginPlatform[];
  minAppVersion?: string;
}

const PLATFORMS = new Set<PluginPlatform>(['web', 'desktop', 'mobile']);

function isCapability(value: unknown): value is PluginCapabilityKind {
  return value === 'storage' || value === 'kind' || value === 'feature';
}

function parsePlatforms(raw: unknown): PluginPlatform[] | undefined {
  if (raw == null) return undefined;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(
      'manifest.platforms must be a non-empty array when present',
    );
  }
  if (
    !raw.every(
      item => typeof item === 'string' && PLATFORMS.has(item as PluginPlatform),
    )
  ) {
    throw new Error(
      'manifest.platforms entries must be web | desktop | mobile',
    );
  }
  return [...new Set(raw as PluginPlatform[])];
}

/**
 * 解析插件目录下的 manifest.json 内容。
 * @throws 结构非法时抛错
 */
export function parseDiskPluginManifest(raw: unknown): DiskPluginManifest {
  if (raw == null || typeof raw !== 'object') {
    throw new Error('manifest must be an object');
  }
  const obj = raw as Record<string, unknown>;
  const { id, name, version, main, capabilities, minAppVersion, platforms } =
    obj;

  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('manifest.id must be a non-empty string');
  }
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('manifest.name must be a non-empty string');
  }
  if (typeof version !== 'string' || !version.trim()) {
    throw new Error('manifest.version must be a non-empty string');
  }
  if (typeof main !== 'string' || !main.trim()) {
    throw new Error('manifest.main must be a non-empty string');
  }
  if (!Array.isArray(capabilities) || capabilities.length === 0) {
    throw new Error('manifest.capabilities must be a non-empty array');
  }
  if (!capabilities.every(isCapability)) {
    throw new Error(
      'manifest.capabilities entries must be storage | kind | feature',
    );
  }
  if (minAppVersion != null && typeof minAppVersion !== 'string') {
    throw new Error('manifest.minAppVersion must be a string when present');
  }
  const parsedPlatforms = parsePlatforms(platforms);

  return {
    id: id.trim(),
    name: name.trim(),
    version: version.trim(),
    main: main.trim(),
    capabilities: [...capabilities],
    ...(parsedPlatforms ? { platforms: parsedPlatforms } : {}),
    ...(typeof minAppVersion === 'string' && minAppVersion.trim()
      ? { minAppVersion: minAppVersion.trim() }
      : {}),
  };
}
