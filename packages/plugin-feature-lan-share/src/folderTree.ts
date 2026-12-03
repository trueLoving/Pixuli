/** LAN 列表用文件夹树（与 App workspace/folderTree 语义对齐，避免依赖 app） */

export interface WorkspaceFolderNode {
  path: string;
  name: string;
  processableAssetCount: number;
  children: WorkspaceFolderNode[];
}

function dirname(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, '/');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

function ensureChild(
  parent: WorkspaceFolderNode,
  path: string,
  name: string,
): WorkspaceFolderNode {
  let child = parent.children.find(node => node.path === path);
  if (!child) {
    child = { path, name, processableAssetCount: 0, children: [] };
    parent.children.push(child);
  }
  return child;
}

export function buildWorkspaceFolderTree(
  relativePaths: string[],
  emptyFolders: string[] = [],
): WorkspaceFolderNode {
  const root: WorkspaceFolderNode = {
    path: '',
    name: '',
    processableAssetCount: 0,
    children: [],
  };

  for (const relativePath of relativePaths) {
    if (!relativePath) continue;
    root.processableAssetCount += 1;

    const dir = dirname(relativePath);
    if (!dir) continue;

    const segments = dir.split('/').filter(Boolean);
    let current = root;
    let accumulated = '';

    for (let index = 0; index < segments.length; index += 1) {
      const segment = segments[index] ?? '';
      accumulated = accumulated ? `${accumulated}/${segment}` : segment;
      current = ensureChild(current, accumulated, segment);
      if (index === segments.length - 1) {
        current.processableAssetCount += 1;
      }
    }
  }

  for (const folderPath of emptyFolders) {
    if (!folderPath) continue;
    const segments = folderPath.replace(/\\/g, '/').split('/').filter(Boolean);
    let current = root;
    let accumulated = '';
    for (const segment of segments) {
      accumulated = accumulated ? `${accumulated}/${segment}` : segment;
      current = ensureChild(current, accumulated, segment);
    }
  }

  const sortNodes = (nodes: WorkspaceFolderNode[]) => {
    nodes.sort((a, b) => a.name.localeCompare(b.name));
    for (const node of nodes) {
      sortNodes(node.children);
    }
  };
  sortNodes(root.children);

  return root;
}
