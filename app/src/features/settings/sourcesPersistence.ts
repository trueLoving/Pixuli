import {
  buildSourcesFile,
  normalizeStoredSources,
  parseSourcesFileText,
  stringifySourcesFile,
  type SourcesFile,
  type StoredSourceEntry,
} from '@pixuli/core/sources';
import {
  readSourcesFileText,
  writeSourcesFileText,
} from '@/features/settings/sourcesIo';

/** 旧连接簿：数组直接存在 localStorage */
export const LEGACY_SOURCES_KEY = 'pixuli.sources.v3';
export const LEGACY_SELECTED_SOURCE_KEY = 'pixuli.selectedSourceId';

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

/** 读取旧 localStorage 连接簿，包含 v2 / v1 迁移 */
export function loadLegacySources(): StoredSourceEntry[] {
  try {
    const raw = readLocal(LEGACY_SOURCES_KEY);
    if (raw) {
      return normalizeStoredSources(JSON.parse(raw));
    }

    const v2Raw = readLocal('pixuli.sources.v2');
    if (v2Raw) {
      const data = JSON.parse(v2Raw);
      if (Array.isArray(data)) {
        const migrated = normalizeStoredSources(
          data.map((s: Record<string, unknown>) =>
            s.type || s.pluginId ? s : { ...s, type: 'github' },
          ),
        );
        if (migrated.length > 0) return migrated;
      }
    }

    const v1Raw = readLocal('pixuli.github.sources.v1');
    if (v1Raw) {
      const data = JSON.parse(v1Raw);
      if (Array.isArray(data)) {
        return normalizeStoredSources(
          data.map((s: Record<string, unknown>) => ({ ...s, type: 'github' })),
        );
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function loadLegacySelectedSourceId(): string | null {
  return readLocal(LEGACY_SELECTED_SOURCE_KEY);
}

/**
 * 旧键保留为同步副本，供启动早期按已有源启用存储插件的逻辑读取。
 * 权威数据是 sources.json。
 */
function mirrorLegacy(file: SourcesFile): void {
  writeLocal(LEGACY_SOURCES_KEY, JSON.stringify(file.items));
  if (file.selectedSourceId) {
    writeLocal(LEGACY_SELECTED_SOURCE_KEY, file.selectedSourceId);
  } else {
    try {
      localStorage.removeItem(LEGACY_SELECTED_SOURCE_KEY);
    } catch {
      // ignore
    }
  }
}

let persistQueue: Promise<void> = Promise.resolve();
let persistenceBlocked = false;
let loaded = false;

function enqueueWrite(file: SourcesFile): Promise<void> {
  const text = stringifySourcesFile(file);
  persistQueue = persistQueue
    .then(() => writeSourcesFileText(text))
    .catch(error => {
      console.warn('[sources] persist failed:', error);
    });
  return persistQueue;
}

/** 将当前连接簿写入 sources.json，并同步旧键副本 */
export function persistSources(
  items: StoredSourceEntry[],
  selectedSourceId: string | null,
): void {
  const file = buildSourcesFile(items, selectedSourceId);
  mirrorLegacy(file);
  if (persistenceBlocked || !loaded) return;
  void enqueueWrite(file);
}

/**
 * 启动时读取 sources.json。
 * 文件不存在时，从旧 localStorage 连接簿迁入并写入新文件。
 * 文件无法读取或无法解析时，本次运行不写回，避免覆盖原文件。
 */
export async function loadSourcesFile(): Promise<SourcesFile> {
  const legacy = (): SourcesFile =>
    buildSourcesFile(loadLegacySources(), loadLegacySelectedSourceId());

  let result: { text: string | null; failed?: boolean };
  try {
    result = await readSourcesFileText();
  } catch (error) {
    console.warn('[sources] read failed:', error);
    result = { text: null, failed: true };
  }

  loaded = true;

  if (result.failed) {
    persistenceBlocked = true;
    return legacy();
  }

  if (result.text != null) {
    const parsed = parseSourcesFileText(result.text);
    if (parsed) {
      persistenceBlocked = false;
      mirrorLegacy(parsed);
      return parsed;
    }
    console.warn('[sources] sources.json 无法解析，本次不覆盖该文件');
    persistenceBlocked = true;
    return legacy();
  }

  const migrated = legacy();
  persistenceBlocked = false;
  mirrorLegacy(migrated);
  await enqueueWrite(migrated);
  return migrated;
}

export function whenSourcesPersisted(): Promise<void> {
  return persistQueue;
}

export function resetSourcesPersistenceForTest(): void {
  persistQueue = Promise.resolve();
  persistenceBlocked = false;
  loaded = false;
}
