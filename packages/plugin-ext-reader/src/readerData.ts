export const READER_DATA_VERSION = 1 as const;

export type ReaderReadingMode = 'scroll' | 'page';

export type ReaderProgress = {
  page: number;
  updatedAt: string;
};

export type ReaderBookmark = {
  path: string;
  page: number;
  title: string;
};

export interface ReaderPluginData {
  version: typeof READER_DATA_VERSION;
  lastOpenedPath: string | null;
  progress: Record<string, ReaderProgress>;
  bookmarks: ReaderBookmark[];
  invertPages: boolean;
  readingMode: ReaderReadingMode;
}

export const DEFAULT_READER_DATA: ReaderPluginData = {
  version: READER_DATA_VERSION,
  lastOpenedPath: null,
  progress: {},
  bookmarks: [],
  invertPages: false,
  readingMode: 'scroll',
};

export function parseReadingMode(raw: unknown): ReaderReadingMode {
  return raw === 'page' ? 'page' : 'scroll';
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function parseProgress(raw: unknown): Record<string, ReaderProgress> {
  const record = asRecord(raw);
  const progress: Record<string, ReaderProgress> = {};
  for (const [path, value] of Object.entries(record)) {
    if (!path) continue;
    const item = asRecord(value);
    const page = Number(item.page);
    if (!Number.isFinite(page) || page < 1) continue;
    progress[path] = {
      page: Math.floor(page),
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
    };
  }
  return progress;
}

function parseBookmarks(raw: unknown): ReaderBookmark[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const bookmarks: ReaderBookmark[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    const path = typeof record.path === 'string' ? record.path.trim() : '';
    const page = Number(record.page);
    if (!path || !Number.isFinite(page) || page < 1) continue;
    const key = `${path}#${Math.floor(page)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bookmarks.push({
      path,
      page: Math.floor(page),
      title: typeof record.title === 'string' ? record.title : '',
    });
  }
  return bookmarks;
}

export function parseReaderPluginData(raw: unknown): Partial<ReaderPluginData> {
  const record = asRecord(raw);
  const parsed: Partial<ReaderPluginData> = {
    version: READER_DATA_VERSION,
    progress: parseProgress(record.progress),
    bookmarks: parseBookmarks(record.bookmarks),
    invertPages: record.invertPages === true,
    readingMode: parseReadingMode(record.readingMode),
  };
  if (typeof record.lastOpenedPath === 'string' && record.lastOpenedPath) {
    parsed.lastOpenedPath = record.lastOpenedPath;
  } else if (record.lastOpenedPath === null) {
    parsed.lastOpenedPath = null;
  }
  return parsed;
}

export function bookmarkKey(path: string, page: number): string {
  return `${path}#${page}`;
}

export function hasBookmark(
  bookmarks: ReaderBookmark[],
  path: string,
  page: number,
): boolean {
  return bookmarks.some(item => item.path === path && item.page === page);
}

export function toggleBookmark(
  bookmarks: ReaderBookmark[],
  next: ReaderBookmark,
): ReaderBookmark[] {
  if (hasBookmark(bookmarks, next.path, next.page)) {
    return bookmarks.filter(
      item => !(item.path === next.path && item.page === next.page),
    );
  }
  return [...bookmarks, next].sort((a, b) => {
    const pathCmp = a.path.localeCompare(b.path, 'zh');
    return pathCmp !== 0 ? pathCmp : a.page - b.page;
  });
}

export function bookmarksForPath(
  bookmarks: ReaderBookmark[],
  path: string,
): ReaderBookmark[] {
  return bookmarks.filter(item => item.path === path);
}
