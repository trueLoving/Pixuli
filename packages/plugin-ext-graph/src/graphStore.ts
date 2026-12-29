import type { LocalVault } from '@pixuli/core/vault';
import {
  GRAPH_NODE_TYPES,
  nodeDir,
  nodePath,
  normalizeGraphRoot,
  parseNodePath,
  schemaPath,
  type GraphNodeType,
} from './graphRoot';
import {
  parseNodeMarkdown,
  serializeNodeMarkdown,
  slugifyNodeId,
  uniqueNodeId,
  type GraphNodeDocument,
} from './nodeMarkdown';

export type GraphNode = GraphNodeDocument & {
  path: string;
};

export type GraphVault = Pick<
  LocalVault,
  | 'list'
  | 'getByPath'
  | 'importFile'
  | 'writeContent'
  | 'createFolder'
  | 'adapter'
>;

const SCHEMA = {
  version: 1,
  types: [...GRAPH_NODE_TYPES],
};

function decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

async function writeIndexedFile(
  vault: GraphVault,
  path: string,
  content: string,
): Promise<void> {
  const bytes = encode(content);
  const existing = await vault.getByPath(path);
  if (existing && !existing.deletedAt) {
    await vault.writeContent(path, bytes);
    return;
  }
  await vault.adapter.writeFile(path, bytes);
  await vault.importFile(path, path, {
    name: path.split('/').pop() || path,
  });
}

async function readNodeFile(
  vault: GraphVault,
  path: string,
  fallback: { id: string; type: GraphNodeType },
): Promise<GraphNode> {
  const raw = decode(await vault.adapter.readFile(path));
  return { ...parseNodeMarkdown(raw, fallback), path };
}

export async function ensureGraph(
  vault: GraphVault,
  root: string,
): Promise<string> {
  const base = normalizeGraphRoot(root);
  await vault.createFolder(base);
  await vault.createFolder(`${base}/sentences`);
  await vault.createFolder(`${base}/words`);
  await vault.createFolder(`${base}/phrases`);
  const schema = schemaPath(base);
  if (!(await vault.adapter.exists(schema))) {
    await writeIndexedFile(
      vault,
      schema,
      `${JSON.stringify(SCHEMA, null, 2)}\n`,
    );
  }
  return base;
}

export async function listGraphNodes(
  vault: GraphVault,
  root: string,
): Promise<GraphNode[]> {
  const base = normalizeGraphRoot(root);
  const entries = await vault.list();
  const nodes: GraphNode[] = [];
  for (const entry of entries) {
    if (entry.deletedAt) continue;
    const identity = parseNodePath(base, entry.relativePath);
    if (!identity) continue;
    if (!(await vault.adapter.exists(entry.relativePath))) continue;
    nodes.push(await readNodeFile(vault, entry.relativePath, identity));
  }
  return nodes.sort((a, b) => {
    const typeCmp =
      GRAPH_NODE_TYPES.indexOf(a.type) - GRAPH_NODE_TYPES.indexOf(b.type);
    if (typeCmp !== 0) return typeCmp;
    return a.body.localeCompare(b.body, 'zh') || a.id.localeCompare(b.id, 'zh');
  });
}

export async function loadGraph(
  vault: GraphVault,
  root: string,
): Promise<GraphNode[]> {
  const base = await ensureGraph(vault, root);
  return listGraphNodes(vault, base);
}

export async function createGraphNode(
  vault: GraphVault,
  root: string,
  type: GraphNodeType,
  body: string,
): Promise<GraphNode> {
  const text = body.trim();
  if (!text) throw new Error('Node text is required');
  const base = await ensureGraph(vault, root);
  const existing = await listGraphNodes(vault, base);
  const taken = existing
    .filter(node => node.type === type)
    .map(node => node.id);
  const id = uniqueNodeId(slugifyNodeId(text), taken);
  const dir = nodeDir(base, type, id);
  const path = nodePath(base, type, id);
  await vault.createFolder(dir);
  const doc: GraphNodeDocument = {
    id,
    type,
    body: text,
    links: [],
    primary: null,
  };
  await writeIndexedFile(vault, path, serializeNodeMarkdown(doc));
  return { ...doc, path };
}

export async function saveGraphNode(
  vault: GraphVault,
  node: GraphNode,
  patch: Partial<Pick<GraphNodeDocument, 'body' | 'links' | 'primary'>>,
): Promise<GraphNode> {
  const next: GraphNode = {
    ...node,
    ...patch,
    body: (patch.body ?? node.body).trim(),
  };
  if (!next.body) throw new Error('Node text is required');
  const serialized = serializeNodeMarkdown(next);
  const parsed = parseNodeMarkdown(serialized, {
    id: node.id,
    type: node.type,
  });
  await writeIndexedFile(vault, node.path, serialized);
  return { ...parsed, path: node.path, id: node.id, type: node.type };
}

export async function linkSentence(
  vault: GraphVault,
  node: GraphNode,
  sentenceId: string,
): Promise<GraphNode> {
  if (node.type === 'sentence') {
    throw new Error('Sentence does not store links');
  }
  const id = sentenceId.trim();
  if (!id) throw new Error('Sentence id is required');
  const links = node.links.includes(id) ? node.links : [...node.links, id];
  return saveGraphNode(vault, node, {
    links,
    primary: node.primary ?? id,
  });
}

export async function unlinkSentence(
  vault: GraphVault,
  node: GraphNode,
  sentenceId: string,
): Promise<GraphNode> {
  if (node.type === 'sentence') {
    throw new Error('Sentence does not store links');
  }
  const links = node.links.filter(id => id !== sentenceId);
  const primary =
    node.primary && links.includes(node.primary)
      ? node.primary
      : (links[0] ?? null);
  return saveGraphNode(vault, node, { links, primary });
}

export async function setPrimarySentence(
  vault: GraphVault,
  node: GraphNode,
  sentenceId: string,
): Promise<GraphNode> {
  if (node.type === 'sentence') {
    throw new Error('Sentence does not store links');
  }
  if (!node.links.includes(sentenceId)) {
    throw new Error('Primary sentence must already be linked');
  }
  return saveGraphNode(vault, node, { primary: sentenceId });
}

export function sentencesOf(nodes: GraphNode[]): GraphNode[] {
  return nodes.filter(node => node.type === 'sentence');
}

export function nodesLinkedTo(
  nodes: GraphNode[],
  sentenceId: string,
): GraphNode[] {
  return nodes.filter(
    node => node.type !== 'sentence' && node.links.includes(sentenceId),
  );
}

/** Word / Phrase 的例句始终从 Primary Sentence 现读，不写回词条 */
export function exampleOf(
  nodes: GraphNode[],
  node: GraphNode,
): GraphNode | null {
  if (node.type === 'sentence') return node;
  if (!node.primary) return null;
  return (
    nodes.find(item => item.type === 'sentence' && item.id === node.primary) ??
    null
  );
}
