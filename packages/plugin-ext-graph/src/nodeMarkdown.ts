import { isGraphNodeType, type GraphNodeType } from './graphRoot';

export type GraphNodeDocument = {
  id: string;
  type: GraphNodeType;
  body: string;
  links: string[];
  primary: string | null;
};

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function uniqueIds(values: string[]): string[] {
  const seen = new Set<string>();
  const next: string[] = [];
  for (const raw of values) {
    const id = raw.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

function parseScalar(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseFrontmatter(block: string): {
  id: string;
  type: string;
  primary: string;
  links: string[];
} {
  const lines = block.split(/\r?\n/);
  let id = '';
  let type = '';
  let primary = '';
  const links: string[] = [];
  let readingLinks = false;

  for (const line of lines) {
    if (readingLinks) {
      const item = /^\s*-\s+(.+)$/.exec(line);
      if (item) {
        links.push(parseScalar(item[1] ?? ''));
        continue;
      }
      readingLinks = false;
    }
    const match = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    const value = match[2] ?? '';
    if (key === 'links') {
      readingLinks = true;
      const inline = value.trim();
      if (inline.startsWith('[') && inline.endsWith(']')) {
        links.push(
          ...inline
            .slice(1, -1)
            .split(',')
            .map(part => parseScalar(part))
            .filter(Boolean),
        );
        readingLinks = false;
      }
      continue;
    }
    if (key === 'id') id = parseScalar(value);
    if (key === 'type') type = parseScalar(value);
    if (key === 'primary') primary = parseScalar(value);
  }

  return { id, type, primary, links: uniqueIds(links) };
}

function escapeScalar(value: string): string {
  if (!value) return '""';
  if (/[:#\n]|^\s|\s$/.test(value)) return JSON.stringify(value);
  return value;
}

/** 解析节点 `node.md`；缺字段时用路径推断的身份补齐 */
export function parseNodeMarkdown(
  raw: string,
  fallback: { id: string; type: GraphNodeType },
): GraphNodeDocument {
  const text = String(raw ?? '');
  const match = FRONTMATTER.exec(text);
  if (!match) {
    return {
      id: fallback.id,
      type: fallback.type,
      body: text.replace(/^\uFEFF/, '').trim(),
      links: [],
      primary: null,
    };
  }
  const front = parseFrontmatter(match[1] ?? '');
  const type = isGraphNodeType(front.type) ? front.type : fallback.type;
  const links = type === 'sentence' ? [] : front.links;
  const primary =
    type === 'sentence'
      ? null
      : front.primary && links.includes(front.primary)
        ? front.primary
        : (links[0] ?? null);
  return {
    id: front.id || fallback.id,
    type,
    body: (match[2] ?? '').replace(/^\uFEFF/, '').trim(),
    links,
    primary,
  };
}

export function serializeNodeMarkdown(doc: GraphNodeDocument): string {
  const links = doc.type === 'sentence' ? [] : uniqueIds(doc.links);
  const primary =
    doc.type === 'sentence'
      ? null
      : doc.primary && links.includes(doc.primary)
        ? doc.primary
        : (links[0] ?? null);
  const lines = ['---', `id: ${escapeScalar(doc.id)}`, `type: ${doc.type}`];
  if (doc.type !== 'sentence') {
    lines.push(`primary: ${primary ? escapeScalar(primary) : '""'}`);
    if (links.length === 0) {
      lines.push('links: []');
    } else {
      lines.push('links:');
      for (const link of links) lines.push(`  - ${escapeScalar(link)}`);
    }
  }
  lines.push('---', '', doc.body.trim(), '');
  return lines.join('\n');
}

/** 从正文生成文件夹名；保留字母数字与中日韩文字 */
export function slugifyNodeId(text: string): string {
  const slug = String(text ?? '')
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'node';
}

export function uniqueNodeId(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}
