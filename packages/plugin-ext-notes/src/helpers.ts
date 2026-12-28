export const PLUGIN_ID = 'ext.notes';
export const VIEW_ID = 'ext.notes';
/** 默认笔记根：工作区根（空字符串；输入框展示为 `/`） */
export const DEFAULT_ROOT = '';
/** 工作区根目录在输入框中的展示写法 */
export const WORKSPACE_ROOT_LABEL = '/';
export const STYLE_ID = 'ext-notes-style';
/** 笔记根：插件设置键（workspace scope，写工作区 `.pixuli/settings.json`） */
export const ROOT_SETTING_KEY = 'ext.notes.root';
export const ROOT_STORAGE_KEY = 'pixuli.plugin.ext.notes.root.v1';
/** 旧版全局侧栏键；仅作「该工作区尚无记录」时的回退，不再写入 */
export const SIDEBAR_STORAGE_KEY = 'pixuli.plugin.ext.notes.sidebar.v1';
export const SIDEBAR_WIDTH_STORAGE_KEY =
  'pixuli.plugin.ext.notes.sidebar-width.v1';
/**
 * 本机 UI 偏好（按工作区分桶，不进 settings.json、不同步）：
 * `{ [workspaceRootPath]: { 'ext.notes.sidebar.open'?: boolean, 'ext.notes.sidebar.width'?: number } }`
 */
export const UI_PREFS_STORAGE_KEY = 'pixuli.plugin.ext.notes.ui.v1';
export const UI_PREF_SIDEBAR_OPEN = 'ext.notes.sidebar.open';
export const UI_PREF_SIDEBAR_WIDTH = 'ext.notes.sidebar.width';
export const UI_PREF_EXPANDED_FOLDERS = 'ext.notes.tree.expanded';
/** 最多保留的工作区条目数（超出丢弃最久未写入的） */
export const UI_PREFS_MAX_WORKSPACES = 50;
/** 默认比旧 16.5rem 更宽，长文件名少被截断 */
export const SIDEBAR_WIDTH_DEFAULT = 320;
export const SIDEBAR_WIDTH_MIN = 240;
export const SIDEBAR_WIDTH_MAX = 520;
export const AUTOSAVE_MS = 600;

export type FileTreeNode = {
  type: 'dir' | 'file';
  name: string;
  path: string;
  children?: FileTreeNode[];
};

export function sanitizeNoteTitle(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80);
}

/**
 * 规范化笔记根目录。
 * - `''` / `/` → 工作区根（空字符串）
 * - 非法（含 `.` / `..`）→ 回退默认工作区根
 */
export function normalizeRoot(raw: unknown): string {
  const trimmed = String(raw ?? '')
    .replace(/\\/g, '/')
    .trim();
  if (trimmed === '' || trimmed === '/') return '';
  const value = trimmed.replace(/^\/+|\/+$/g, '').replace(/\/+/g, '/');
  if (!value || value.split('/').some(part => part === '.' || part === '..')) {
    return DEFAULT_ROOT;
  }
  return value;
}

/** 输入框展示：工作区根显示为 `/` */
export function formatRootInput(root: string): string {
  const base = normalizeRoot(root);
  return base ? base : WORKSPACE_ROOT_LABEL;
}

export function joinRelative(dir: string, name: string): string {
  const base = normalizeRoot(dir);
  const file = String(name ?? '').replace(/^\/+/, '');
  return base ? `${base}/${file}` : file;
}

/** 文件相对路径的父目录（工作区根 → `''`） */
export function parentDirOfPath(relativePath: string): string {
  const normalized = String(relativePath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

function isUnderRoot(base: string, path: string): boolean {
  if (!base) return true;
  return path === base || path.startsWith(`${base}/`);
}

/** 笔记根下可选的新建目标目录（含根自身） */
export function foldersUnderNotesRoot(
  notesRoot: string,
  folderPaths: string[],
): string[] {
  const base = normalizeRoot(notesRoot);
  const set = new Set<string>([base]);
  for (const raw of folderPaths) {
    const folder = normalizeRoot(raw);
    if (!folder) continue;
    if (isUnderRoot(base, folder)) set.add(folder);
  }
  return Array.from(set).sort((a, b) => {
    if (a === base) return -1;
    if (b === base) return 1;
    return a.localeCompare(b, 'zh');
  });
}

/**
 * 新建默认目录：优先树里最近点过的目录，其次当前笔记父目录，最后笔记根。
 * `preferredFolder === null/undefined` 表示未点过目录；`''` 表示工作区根。
 */
export function defaultCreateFolder(options: {
  notesRoot: string;
  selectedPath?: string | null;
  preferredFolder?: string | null;
  folderPaths: string[];
}): string {
  const base = normalizeRoot(options.notesRoot);
  const allowed = new Set(foldersUnderNotesRoot(base, options.folderPaths));
  if (
    options.preferredFolder !== undefined &&
    options.preferredFolder !== null
  ) {
    const preferred = normalizeRoot(options.preferredFolder);
    if (allowed.has(preferred)) return preferred;
  }
  const selected = String(options.selectedPath ?? '').replace(/\\/g, '/');
  if (selected) {
    const parent = parentDirOfPath(selected);
    if (allowed.has(parent)) return parent;
  }
  return base;
}

/** 在已选目录下追加可选子文件夹名 */
export function resolveCreateFolder(
  selectedFolder: string,
  childName?: string,
): string {
  const base = normalizeRoot(selectedFolder);
  const child = sanitizeNoteTitle(childName ?? '');
  if (!child) return base;
  return joinRelative(base, child);
}

/** 路径 basename（磁盘文件名；可能含时间戳前缀） */
export function fileDisplayName(relativePath: string): string {
  const normalized = String(relativePath ?? '').replace(/\\/g, '/');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? normalized : normalized.slice(slash + 1);
}

/**
 * 与资源库一致的展示名：优先 vault `entry.name`，否则回退 basename。
 * （入库路径常为 `timestamp-原名`，库内展示仍用元数据 name。）
 */
export function assetDisplayName(
  relativePath: string,
  entryName?: string | null,
): string {
  const named = String(entryName ?? '').trim();
  if (named) return named;
  return fileDisplayName(relativePath);
}

/** 编辑展示名时的净化（不改磁盘路径） */
export function sanitizeAssetDisplayName(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/** 新建笔记时的磁盘文件名 → `xxx.md` */
export function noteFileNameFromTitle(title: string): string {
  const withoutExt = String(title ?? '').replace(/\.md$/i, '');
  const stem = sanitizeNoteTitle(withoutExt) || '未命名';
  return `${stem}.md`;
}

export function noteFilePath(
  root: string,
  title: string,
  existingPaths: string[],
  parentDir?: string,
): string {
  const dir =
    parentDir !== undefined ? normalizeRoot(parentDir) : normalizeRoot(root);
  const fileName = noteFileNameFromTitle(title);
  const stem = fileName.replace(/\.md$/i, '');
  const taken = new Set(existingPaths);
  let path = joinRelative(dir, fileName);
  let n = 2;
  while (taken.has(path)) {
    path = joinRelative(dir, `${stem}-${n}.md`);
    n += 1;
  }
  return path;
}

/**
 * 复制笔记目标路径：`原名-副本.md`（可改后缀），撞名再 `-2`。
 * 默认落到源文件同目录。
 */
export function copyNotePath(
  sourcePath: string,
  existingPaths: string[],
  options?: { targetDir?: string; copySuffix?: string },
): string {
  const source = String(sourcePath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const dir =
    options?.targetDir !== undefined
      ? normalizeRoot(options.targetDir)
      : parentDirOfPath(source);
  const stem = fileDisplayName(source).replace(/\.md$/i, '') || '未命名';
  const suffix = sanitizeNoteTitle(options?.copySuffix ?? '副本') || '副本';
  return noteFilePath('', `${stem}-${suffix}`, existingPaths, dir);
}

export function isNotePath(root: string, relativePath: string): boolean {
  const base = normalizeRoot(root);
  const path = String(relativePath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!/\.md$/i.test(path) || path.endsWith('/.pixuli-keep')) return false;
  if (!base) return true;
  return path === `${base}.md` || path.startsWith(`${base}/`);
}

export function stemOf(relativePath: string): string {
  return fileDisplayName(relativePath).replace(/\.md$/i, '');
}

export function buildFileTree(
  root: string,
  mdPaths: string[],
  folderPaths: string[] = [],
  namesByPath: Record<string, string> = {},
): FileTreeNode {
  const base = normalizeRoot(root);
  const rootNode: FileTreeNode = {
    type: 'dir',
    name: base ? base.split('/').pop() || base : WORKSPACE_ROOT_LABEL,
    path: base,
    children: [],
  };

  const ensureDir = (absolute: string): FileTreeNode | null => {
    const normalized = normalizeRoot(absolute);
    if (normalized === base) return rootNode;
    if (!isUnderRoot(base, normalized)) return null;
    const relative = base ? normalized.slice(base.length + 1) : normalized;
    const parts = relative.split('/').filter(Boolean);
    let node = rootNode;
    let cursor = base;
    for (const part of parts) {
      cursor = joinRelative(cursor, part);
      let child = node.children?.find(
        item => item.type === 'dir' && item.path === cursor,
      );
      if (!child) {
        child = { type: 'dir', name: part, path: cursor, children: [] };
        node.children = node.children ?? [];
        node.children.push(child);
      }
      node = child;
    }
    return node;
  };

  for (const folder of folderPaths) {
    const normalized = normalizeRoot(folder);
    if (isUnderRoot(base, normalized)) {
      ensureDir(normalized);
    }
  }

  for (const filePath of mdPaths) {
    const path = String(filePath).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!isNotePath(base, path)) continue;
    const parent = path.includes('/')
      ? path.slice(0, path.lastIndexOf('/'))
      : '';
    const dirNode =
      parent && isUnderRoot(base, parent) ? ensureDir(parent) : rootNode;
    if (!dirNode) continue;
    dirNode.children = dirNode.children ?? [];
    if (dirNode.children.some(item => item.path === path)) continue;
    dirNode.children.push({
      type: 'file',
      name: assetDisplayName(path, namesByPath[path]),
      path,
    });
  }

  const sortNode = (node: FileTreeNode) => {
    if (!node.children) return;
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh');
    });
    for (const child of node.children) sortNode(child);
  };
  sortNode(rootNode);
  return rootNode;
}

/** 旧版全局根目录；仅用于一次性迁入当前工作区设置 */
export function readStoredRoot(): string {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_ROOT;
    const raw = localStorage.getItem(ROOT_STORAGE_KEY);
    if (raw === null) return DEFAULT_ROOT;
    return normalizeRoot(raw);
  } catch {
    return DEFAULT_ROOT;
  }
}

export function hasLegacyStoredRoot(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(ROOT_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/** 旧全局笔记根已迁入工作区设置后删除残留键 */
export function clearLegacyStoredRoot(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(ROOT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** 路径改名/移动后同步书签列表 */
export function remapBookmarkPaths(
  bookmarks: readonly string[],
  fromPath: string,
  toPath: string,
): string[] {
  if (!fromPath || fromPath === toPath) {
    return [...bookmarks].sort((a, b) => a.localeCompare(b, 'zh'));
  }
  return [
    ...new Set(bookmarks.map(path => (path === fromPath ? toPath : path))),
  ].sort((a, b) => a.localeCompare(b, 'zh'));
}

type UiPrefsEntry = Record<string, unknown>;
type UiPrefsFile = Record<string, UiPrefsEntry>;

function readUiPrefsFile(): UiPrefsFile {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: UiPrefsFile = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        out[key] = value as UiPrefsEntry;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function readUiPref(workspaceKey: string | null, field: string): unknown {
  if (!workspaceKey) return undefined;
  return readUiPrefsFile()[workspaceKey]?.[field];
}

function writeUiPref(
  workspaceKey: string | null,
  field: string,
  value: boolean | number | Record<string, string[]>,
): void {
  if (!workspaceKey) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const file = readUiPrefsFile();
    const entry = { ...file[workspaceKey], [field]: value };
    // 重新插入使其成为最新；超出上限丢弃最久未写入的工作区
    delete file[workspaceKey];
    file[workspaceKey] = entry;
    const keys = Object.keys(file);
    for (const stale of keys.slice(
      0,
      Math.max(0, keys.length - UI_PREFS_MAX_WORKSPACES),
    )) {
      delete file[stale];
    }
    localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(file));
  } catch {
    // ignore
  }
}

/**
 * 宽屏左侧文件树是否展开；缺省展开。
 * 按工作区记忆；该工作区尚无记录时回退旧全局值。
 */
export function readStoredSidebarOpen(workspaceKey: string | null): boolean {
  const stored = readUiPref(workspaceKey, UI_PREF_SIDEBAR_OPEN);
  if (typeof stored === 'boolean') return stored;
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'hidden';
  } catch {
    return true;
  }
}

export function writeStoredSidebarOpen(
  workspaceKey: string | null,
  open: boolean,
): void {
  writeUiPref(workspaceKey, UI_PREF_SIDEBAR_OPEN, open);
}

export function clampSidebarWidth(px: number): number {
  if (!Number.isFinite(px)) return SIDEBAR_WIDTH_DEFAULT;
  return Math.min(
    SIDEBAR_WIDTH_MAX,
    Math.max(SIDEBAR_WIDTH_MIN, Math.round(px)),
  );
}

/** 按工作区记忆；该工作区尚无记录时回退旧全局值，再回退默认 */
export function readStoredSidebarWidth(workspaceKey: string | null): number {
  const stored = readUiPref(workspaceKey, UI_PREF_SIDEBAR_WIDTH);
  if (typeof stored === 'number') return clampSidebarWidth(stored);
  try {
    if (typeof localStorage === 'undefined') return SIDEBAR_WIDTH_DEFAULT;
    const raw = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
    if (raw == null || raw === '') return SIDEBAR_WIDTH_DEFAULT;
    return clampSidebarWidth(Number(raw));
  } catch {
    return SIDEBAR_WIDTH_DEFAULT;
  }
}

export function writeStoredSidebarWidth(
  workspaceKey: string | null,
  px: number,
): void {
  writeUiPref(workspaceKey, UI_PREF_SIDEBAR_WIDTH, clampSidebarWidth(px));
}

function readExpandedFolderMap(
  workspaceKey: string | null,
): Record<string, string[]> {
  const stored = readUiPref(workspaceKey, UI_PREF_EXPANDED_FOLDERS);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(stored)) {
    if (Array.isArray(value)) {
      out[key] = value.filter(
        (item): item is string => typeof item === 'string',
      );
    }
  }
  return out;
}

/** 本机按工作区和笔记根目录记忆展开的文件夹 */
export function readStoredExpandedFolders(
  workspaceKey: string | null,
  root: string,
): Set<string> {
  const base = normalizeRoot(root);
  const stored = readExpandedFolderMap(workspaceKey)[base] ?? [];
  return new Set([base, ...stored.filter(path => isUnderRoot(base, path))]);
}

export function writeStoredExpandedFolders(
  workspaceKey: string | null,
  root: string,
  expanded: ReadonlySet<string>,
): void {
  if (!workspaceKey) return;
  const base = normalizeRoot(root);
  const map = readExpandedFolderMap(workspaceKey);
  const next = Array.from(expanded)
    .filter(path => isUnderRoot(base, path))
    .sort();
  const previous = map[base];
  if (
    previous &&
    previous.length === next.length &&
    previous.every((path, index) => path === next[index])
  ) {
    return;
  }
  map[base] = next;
  writeUiPref(workspaceKey, UI_PREF_EXPANDED_FOLDERS, map);
}

/** 展开笔记所在目录及其上级目录，保留其他已展开目录 */
export function expandNoteParents(
  previous: Set<string>,
  root: string,
  notePath: string,
): Set<string> {
  const base = normalizeRoot(root);
  const parent = parentDirOfPath(notePath);
  const next = new Set(previous);
  next.add(base);
  if (parent && isUnderRoot(base, parent)) {
    const relative = base ? parent.slice(base.length + 1) : parent;
    let cursor = base;
    for (const part of relative.split('/').filter(Boolean)) {
      cursor = cursor ? `${cursor}/${part}` : part;
      next.add(cursor);
    }
  }
  return next.size === previous.size ? previous : next;
}

export function textKey(name: string): string {
  return `plugin.${PLUGIN_ID}.${name}`;
}
