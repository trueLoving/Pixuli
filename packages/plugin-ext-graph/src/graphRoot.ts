export const DEFAULT_GRAPH_ROOT = 'graph';
export const ROOT_SETTING_KEY = 'ext.graph.root';
export const SCHEMA_FILE = 'schema.json';
export const NODE_FILE = 'node.md';

export const GRAPH_NODE_TYPES = ['sentence', 'word', 'phrase'] as const;
export type GraphNodeType = (typeof GRAPH_NODE_TYPES)[number];

export const GRAPH_TYPE_FOLDERS: Record<GraphNodeType, string> = {
  sentence: 'sentences',
  word: 'words',
  phrase: 'phrases',
};

/** 规范化图谱根目录；非法路径回退默认 `graph` */
export function normalizeGraphRoot(raw: unknown): string {
  const trimmed = String(raw ?? '')
    .replace(/\\/g, '/')
    .trim();
  if (!trimmed || trimmed === '/') return DEFAULT_GRAPH_ROOT;
  const value = trimmed.replace(/^\/+|\/+$/g, '').replace(/\/+/g, '/');
  if (
    !value ||
    value.split('/').some(part => !part || part === '.' || part === '..')
  ) {
    return DEFAULT_GRAPH_ROOT;
  }
  return value;
}

export function joinGraphPath(root: string, ...parts: string[]): string {
  const base = normalizeGraphRoot(root);
  const rest = parts
    .map(part => String(part ?? '').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
  return rest ? `${base}/${rest}` : base;
}

export function typeFolder(type: GraphNodeType): string {
  return GRAPH_TYPE_FOLDERS[type];
}

export function nodeDir(root: string, type: GraphNodeType, id: string): string {
  return joinGraphPath(root, typeFolder(type), id);
}

export function nodePath(
  root: string,
  type: GraphNodeType,
  id: string,
): string {
  return `${nodeDir(root, type, id)}/${NODE_FILE}`;
}

export function schemaPath(root: string): string {
  return joinGraphPath(root, SCHEMA_FILE);
}

export function isGraphNodeType(value: unknown): value is GraphNodeType {
  return (
    typeof value === 'string' &&
    (GRAPH_NODE_TYPES as readonly string[]).includes(value)
  );
}

export function typeFromFolder(folder: string): GraphNodeType | null {
  for (const type of GRAPH_NODE_TYPES) {
    if (GRAPH_TYPE_FOLDERS[type] === folder) return type;
  }
  return null;
}

/** 从 `root/sentences/id/node.md` 解析节点身份；不匹配则返回 null */
export function parseNodePath(
  root: string,
  relativePath: string,
): { type: GraphNodeType; id: string } | null {
  const base = normalizeGraphRoot(root);
  const path = String(relativePath ?? '').replace(/\\/g, '/');
  const prefix = `${base}/`;
  if (!path.startsWith(prefix) || !path.endsWith(`/${NODE_FILE}`)) return null;
  const rest = path.slice(prefix.length, path.length - NODE_FILE.length - 1);
  const parts = rest.split('/');
  if (parts.length !== 2) return null;
  const type = typeFromFolder(parts[0] ?? '');
  const id = parts[1] ?? '';
  if (!type || !id || id.startsWith('.')) return null;
  return { type, id };
}
