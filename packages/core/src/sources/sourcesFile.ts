import type { StoredSourceEntry } from '../plugins/types';
import { normalizeStoredSources } from './normalize';

/** 用户数据目录连接簿 `sources.json` 的文件格式 */
export const SOURCES_FILE_KIND = 'pixuli-sources' as const;
export const SOURCES_FILE_SCHEMA_VERSION = 1 as const;

export interface SourcesFile {
  kind: typeof SOURCES_FILE_KIND;
  schemaVersion: typeof SOURCES_FILE_SCHEMA_VERSION;
  selectedSourceId: string | null;
  items: StoredSourceEntry[];
}

export function emptySourcesFile(): SourcesFile {
  return {
    kind: SOURCES_FILE_KIND,
    schemaVersion: SOURCES_FILE_SCHEMA_VERSION,
    selectedSourceId: null,
    items: [],
  };
}

export function buildSourcesFile(
  items: StoredSourceEntry[],
  selectedSourceId: string | null,
): SourcesFile {
  return {
    kind: SOURCES_FILE_KIND,
    schemaVersion: SOURCES_FILE_SCHEMA_VERSION,
    selectedSourceId: selectedSourceId || null,
    items,
  };
}

export function stringifySourcesFile(file: SourcesFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * 解析连接簿文件。
 * 支持目标对象格式，也接受旧的数组格式。
 * 内容不是合法 JSON 或结构无法识别时返回 null。
 */
export function parseSourcesFileText(text: string): SourcesFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return null;
  }

  if (Array.isArray(raw)) {
    return buildSourcesFile(normalizeStoredSources(raw), null);
  }

  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.items)) return null;

  const items = normalizeStoredSources(record.items);
  const selected =
    typeof record.selectedSourceId === 'string'
      ? record.selectedSourceId
      : null;
  return buildSourcesFile(items, selected);
}
