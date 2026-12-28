import type { LocalAssetIndexEntry } from '@pixuli/core/vault';

export type NoteSearchCache = {
  contents: Record<string, string>;
  versions: Map<string, string>;
  revisions: Map<string, number>;
};

export function createNoteSearchCache(): NoteSearchCache {
  return {
    contents: {},
    versions: new Map(),
    revisions: new Map(),
  };
}

function entryVersion(entry: LocalAssetIndexEntry): string {
  return JSON.stringify([
    entry.id,
    entry.updatedAt,
    entry.size,
    entry.syncState ?? '',
    entry.contentDirty ?? false,
  ]);
}

function bump(cache: NoteSearchCache, path: string): void {
  cache.revisions.set(path, (cache.revisions.get(path) ?? 0) + 1);
}

/** 索引变化时丢弃旧正文；未记录版本的缓存也重新读取 */
export function reconcileNoteSearchCache(
  cache: NoteSearchCache,
  entries: readonly LocalAssetIndexEntry[],
): void {
  const present = new Set<string>();
  for (const entry of entries) {
    const path = entry.relativePath;
    present.add(path);
    const version = entryVersion(entry);
    if (cache.versions.get(path) !== version) {
      delete cache.contents[path];
      cache.versions.set(path, version);
      bump(cache, path);
    }
  }
  for (const path of new Set([
    ...Object.keys(cache.contents),
    ...cache.versions.keys(),
  ])) {
    if (!present.has(path)) {
      delete cache.contents[path];
      cache.versions.delete(path);
      bump(cache, path);
    }
  }
}

export function setNoteSearchCache(
  cache: NoteSearchCache,
  path: string,
  content: string,
): void {
  cache.contents[path] = content;
  bump(cache, path);
}

export function invalidateNoteSearchCache(
  cache: NoteSearchCache,
  path: string,
): void {
  delete cache.contents[path];
  cache.versions.delete(path);
  bump(cache, path);
}

export async function loadNoteSearchContents(options: {
  cache: NoteSearchCache;
  paths: readonly string[];
  readFile: (path: string) => Promise<Uint8Array>;
  isCancelled: () => boolean;
  onProgress?: (state: {
    contents: Record<string, string>;
    loaded: number;
    total: number;
  }) => void;
  concurrency?: number;
}): Promise<{ contents: Record<string, string>; failed: number }> {
  const { cache, paths, readFile, isCancelled, onProgress } = options;
  const failedPaths = new Set<string>();
  let cursor = 0;
  let loaded = 0;
  const pending: string[] = [];
  for (const path of paths) {
    if (cache.contents[path] != null) loaded += 1;
    else pending.push(path);
  }

  const snapshot = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const path of paths) {
      const content = cache.contents[path];
      if (content != null) out[path] = content;
    }
    return out;
  };

  let lastReport = Date.now();
  onProgress?.({ contents: snapshot(), loaded, total: paths.length });

  const worker = async () => {
    while (!isCancelled()) {
      const index = cursor++;
      if (index >= pending.length) break;
      const path = pending[index];
      try {
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const revision = cache.revisions.get(path) ?? 0;
          const bytes = await readFile(path);
          if (isCancelled()) return;
          if ((cache.revisions.get(path) ?? 0) === revision) {
            cache.contents[path] = new TextDecoder().decode(bytes);
            break;
          }
          if (cache.contents[path] != null) break;
        }
      } catch {
        if (isCancelled()) return;
        failedPaths.add(path);
      }
      loaded += 1;
      const now = Date.now();
      if (now - lastReport >= 100) {
        lastReport = now;
        onProgress?.({ contents: snapshot(), loaded, total: paths.length });
      }
    }
  };

  const count = Math.min(pending.length, Math.max(1, options.concurrency ?? 4));
  await Promise.all(Array.from({ length: count }, () => worker()));
  return { contents: snapshot(), failed: failedPaths.size };
}
