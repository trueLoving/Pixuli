/** 当前工作区 `.pixuli` 目录的只读盘点：树形列出文件和文件夹，并标注作用。 */

export const PIXULI_ROOT = '.pixuli';

export type PixuliEntryKind = 'dir' | 'file';

export type PixuliRole = {
  key: string;
  params?: Record<string, string>;
};

export type PixuliTreeNode = {
  path: string;
  name: string;
  kind: PixuliEntryKind;
  role: PixuliRole;
  children: PixuliTreeNode[];
};

const FILE_ROLES: Record<string, string> = {
  '.pixuli/config.json': 'workspace.pixuliRole.config',
  '.pixuli/index.json': 'workspace.pixuliRole.index',
  '.pixuli/access.json': 'workspace.pixuliRole.access',
  '.pixuli/settings.json': 'workspace.pixuliRole.settings',
  '.pixuli/plugins.json': 'workspace.pixuliRole.plugins',
  '.pixuli/folders.json': 'workspace.pixuliRole.folders',
  '.pixuli/sync/state.json': 'workspace.pixuliRole.syncState',
  '.pixuli/sync/queue.jsonl': 'workspace.pixuliRole.syncQueue',
  '.pixuli/sync/conflicts.json': 'workspace.pixuliRole.syncConflicts',
  '.pixuli/checkpoints/latest/meta.json': 'workspace.pixuliRole.checkpointMeta',
  '.pixuli/checkpoints/latest/index.json':
    'workspace.pixuliRole.checkpointIndex',
};

const DIR_ROLES: Record<string, string> = {
  '.pixuli': 'workspace.pixuliRole.root',
  '.pixuli/sync': 'workspace.pixuliRole.syncDir',
  '.pixuli/plugins': 'workspace.pixuliRole.pluginsDir',
  '.pixuli/checkpoints': 'workspace.pixuliRole.checkpointsDir',
  '.pixuli/checkpoints/latest': 'workspace.pixuliRole.checkpointLatestDir',
  '.pixuli/checkpoints/latest/files': 'workspace.pixuliRole.checkpointFilesDir',
  '.pixuli/trash': 'workspace.pixuliRole.trashDir',
};

export function normalizePixuliPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function basename(path: string): string {
  const normalized = normalizePixuliPath(path);
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? normalized : normalized.slice(slash + 1);
}

function parentPath(path: string): string {
  const normalized = normalizePixuliPath(path);
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

function pluginIdFromPath(path: string): string | null {
  const match = /^\.pixuli\/plugins\/([^/]+)(?:\/|$)/.exec(path);
  return match?.[1] ?? null;
}

/** 按约定路径标注文件或文件夹的作用；未登记的路径给出通用说明。 */
export function describePixuliPath(
  path: string,
  kind: PixuliEntryKind,
): PixuliRole {
  const normalized = normalizePixuliPath(path);
  if (basename(normalized) === '.pixuli-keep') {
    return { key: 'workspace.pixuliRole.keep' };
  }
  if (kind === 'file') {
    const known = FILE_ROLES[normalized];
    if (known) return { key: known };
    if (normalized.startsWith('.pixuli/checkpoints/latest/files/')) {
      return { key: 'workspace.pixuliRole.checkpointFile' };
    }
    const pluginId = pluginIdFromPath(normalized);
    if (pluginId && normalized.endsWith('/data.json')) {
      return {
        key: 'workspace.pixuliRole.pluginData',
        params: { id: pluginId },
      };
    }
    if (pluginId) {
      return {
        key: 'workspace.pixuliRole.pluginFile',
        params: { id: pluginId },
      };
    }
    if (normalized.startsWith('.pixuli/trash/')) {
      return { key: 'workspace.pixuliRole.trashFile' };
    }
    return { key: 'workspace.pixuliRole.unknownFile' };
  }

  const knownDir = DIR_ROLES[normalized];
  if (knownDir) return { key: knownDir };
  const pluginId = pluginIdFromPath(normalized);
  if (pluginId && normalized === `.pixuli/plugins/${pluginId}`) {
    return {
      key: 'workspace.pixuliRole.pluginDir',
      params: { id: pluginId },
    };
  }
  if (normalized.startsWith('.pixuli/checkpoints/latest/files/')) {
    return { key: 'workspace.pixuliRole.checkpointFilesDir' };
  }
  if (normalized.startsWith('.pixuli/plugins/')) {
    return { key: 'workspace.pixuliRole.pluginNestedDir' };
  }
  return { key: 'workspace.pixuliRole.unknownDir' };
}

function ensureNode(
  nodes: Map<string, PixuliTreeNode>,
  path: string,
  kind: PixuliEntryKind,
): PixuliTreeNode {
  const existing = nodes.get(path);
  if (existing) {
    if (kind === 'dir') existing.kind = 'dir';
    return existing;
  }
  const node: PixuliTreeNode = {
    path,
    name: basename(path) || path,
    kind,
    role: describePixuliPath(path, kind),
    children: [],
  };
  nodes.set(path, node);
  return node;
}

/** 由文件路径和文件夹路径生成 `.pixuli` 树。 */
export function buildPixuliTree(
  filePaths: string[],
  dirPaths: string[] = [],
): PixuliTreeNode {
  const listedFiles = filePaths
    .map(normalizePixuliPath)
    .filter(path => path === PIXULI_ROOT || path.startsWith(`${PIXULI_ROOT}/`));
  const files = new Set(
    listedFiles.filter(
      path =>
        path !== PIXULI_ROOT &&
        !listedFiles.some(
          other => other !== path && other.startsWith(`${path}/`),
        ),
    ),
  );
  const dirs = new Set<string>([PIXULI_ROOT]);
  for (const dir of dirPaths) {
    const normalized = normalizePixuliPath(dir);
    if (
      normalized === PIXULI_ROOT ||
      normalized.startsWith(`${PIXULI_ROOT}/`)
    ) {
      dirs.add(normalized);
    }
  }
  for (const file of files) {
    let parent = parentPath(file);
    while (parent) {
      dirs.add(parent);
      if (parent === PIXULI_ROOT) break;
      parent = parentPath(parent);
    }
  }

  const nodes = new Map<string, PixuliTreeNode>();
  for (const dir of dirs) {
    ensureNode(nodes, dir, 'dir');
  }
  for (const file of files) {
    if (file === PIXULI_ROOT) continue;
    ensureNode(nodes, file, 'file');
  }

  for (const node of nodes.values()) {
    if (node.path === PIXULI_ROOT) continue;
    const parent = nodes.get(parentPath(node.path));
    if (parent && !parent.children.includes(node)) {
      parent.children.push(node);
    }
  }

  const sortNodes = (node: PixuliTreeNode) => {
    node.children.sort((left, right) => {
      if (left.kind !== right.kind) return left.kind === 'dir' ? -1 : 1;
      return left.name.localeCompare(right.name, 'zh');
    });
    for (const child of node.children) sortNodes(child);
  };
  const root = nodes.get(PIXULI_ROOT)!;
  sortNodes(root);
  return root;
}

export function isPixuliTextPath(path: string): boolean {
  return /\.(json|jsonl|txt|md|css|html|xml|yml|yaml)$/i.test(path);
}
