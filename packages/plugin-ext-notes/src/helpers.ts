export const PLUGIN_ID = 'ext.notes';
export const VIEW_ID = 'ext.notes';
export const DEFAULT_ROOT = 'note';
export const STYLE_ID = 'ext-notes-style';
export const ROOT_STORAGE_KEY = 'pixuli.plugin.ext.notes.root.v1';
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

export function normalizeRoot(raw: unknown): string {
  const value = String(raw ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/+/g, '/');
  if (!value || value.split('/').some(part => part === '.' || part === '..')) {
    return DEFAULT_ROOT;
  }
  return value;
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
  const base = normalizeRoot(root);
  const dir = parentDir ? normalizeRoot(parentDir) : base;
  const fileName = noteFileNameFromTitle(title);
  const stem = fileName.replace(/\.md$/i, '');
  const taken = new Set(existingPaths);
  let path = `${dir}/${fileName}`;
  let n = 2;
  while (taken.has(path)) {
    path = `${dir}/${stem}-${n}.md`;
    n += 1;
  }
  return path;
}

export function isNotePath(root: string, relativePath: string): boolean {
  const base = normalizeRoot(root);
  const path = String(relativePath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!/\.md$/i.test(path) || path.endsWith('/.pixuli-keep')) return false;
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
    name: base.split('/').pop() || base,
    path: base,
    children: [],
  };

  const ensureDir = (absolute: string): FileTreeNode | null => {
    const normalized = normalizeRoot(absolute);
    if (!normalized || normalized === base) return rootNode;
    if (!(normalized === base || normalized.startsWith(`${base}/`)))
      return null;
    const parts = normalized
      .slice(base.length + 1)
      .split('/')
      .filter(Boolean);
    let node = rootNode;
    let cursor = base;
    for (const part of parts) {
      cursor = `${cursor}/${part}`;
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
    if (normalized === base || normalized.startsWith(`${base}/`)) {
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
      parent && (parent === base || parent.startsWith(`${base}/`))
        ? ensureDir(parent)
        : rootNode;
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

export function readStoredRoot(): string {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_ROOT;
    return normalizeRoot(
      localStorage.getItem(ROOT_STORAGE_KEY) || DEFAULT_ROOT,
    );
  } catch {
    return DEFAULT_ROOT;
  }
}

export function writeStoredRoot(root: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ROOT_STORAGE_KEY, normalizeRoot(root));
  } catch {
    // ignore
  }
}

export function textKey(name: string): string {
  return `plugin.${PLUGIN_ID}.${name}`;
}
