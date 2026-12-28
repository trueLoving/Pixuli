import type { WorkspaceAdapter } from '@pixuli/core/vault';
import {
  PIXULI_ROOT,
  buildPixuliTree,
  normalizePixuliPath,
  type PixuliTreeNode,
} from '@/features/workspace/pixuliInventory';

function underPixuli(path: string): boolean {
  return path === PIXULI_ROOT || path.startsWith(`${PIXULI_ROOT}/`);
}

/** 递归列表若混入目录路径，去掉那些作为其它路径前缀的项。 */
function listedPixuliFiles(paths: string[]): string[] {
  const normalized = paths.map(normalizePixuliPath).filter(underPixuli);
  return normalized.filter(
    path =>
      path !== PIXULI_ROOT &&
      !normalized.some(other => other !== path && other.startsWith(`${path}/`)),
  );
}

/**
 * 读取当前工作区 `.pixuli` 的文件和文件夹。
 * 递归列表给出文件；浅层列表在能返回目录的平台上补上空文件夹。
 */
export async function loadPixuliInventory(
  adapter: WorkspaceAdapter,
): Promise<PixuliTreeNode | null> {
  const rootExists = await adapter.exists(PIXULI_ROOT).catch(() => false);
  let files: string[] = [];
  try {
    files = listedPixuliFiles(
      await adapter.listFiles(PIXULI_ROOT, { recursive: true }),
    );
  } catch {
    if (!rootExists) return null;
    throw new Error('pixuli-list-failed');
  }
  if (!rootExists && files.length === 0) {
    const shallow = await adapter
      .listFiles(PIXULI_ROOT, { recursive: false })
      .catch(() => [] as string[]);
    if (shallow.length === 0) return null;
  }

  const fileSet = new Set(files);
  const dirs = new Set<string>([PIXULI_ROOT]);
  const queue = [PIXULI_ROOT];
  const seen = new Set<string>();

  while (queue.length > 0) {
    const dir = queue.shift()!;
    if (seen.has(dir)) continue;
    seen.add(dir);
    let listed: string[] = [];
    try {
      listed = (await adapter.listFiles(dir, { recursive: false })).map(
        normalizePixuliPath,
      );
    } catch {
      continue;
    }
    for (const path of listed) {
      if (!underPixuli(path) || fileSet.has(path) || dirs.has(path)) continue;
      dirs.add(path);
      queue.push(path);
    }
  }

  return buildPixuliTree(files, [...dirs]);
}

export const PIXULI_PREVIEW_LIMIT = 64 * 1024;
const SECRET_KEY = /token|password|secret|authorization/i;
const SECRET_ASSIGNMENT =
  /("(?:\\.|[^"\\])*(?:token|password|secret|authorization)(?:\\.|[^"\\])*"\s*:\s*)(?:"(?:\\.|[^"\\])*"|[^,}\]\s]+)/gi;
const SECRET_ASSIGNMENT_OPEN =
  /("(?:\\.|[^"\\])*(?:token|password|secret|authorization)(?:\\.|[^"\\])*"\s*:\s*")(?:\\.|[^"\\])*$/gi;

export type PixuliFilePreview = {
  text: string | null;
  truncated: boolean;
};

function redactSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    out[key] = SECRET_KEY.test(key) ? '***' : redactSecrets(child);
  }
  return out;
}

function redactSecretText(text: string): string {
  return text
    .replace(SECRET_ASSIGNMENT, '$1"***"')
    .replace(SECRET_ASSIGNMENT_OPEN, '$1***');
}

function previewJsonText(text: string): string | null {
  try {
    return `${JSON.stringify(redactSecrets(JSON.parse(text)), null, 2)}\n`;
  } catch {
    return null;
  }
}

function previewStructuredText(text: string): string {
  return previewJsonText(text) ?? redactSecretText(text);
}

/** 读取文本预览；二进制返回 text: null。JSON 中的密钥字段会隐藏。 */
export async function readPixuliFilePreview(
  adapter: WorkspaceAdapter,
  path: string,
): Promise<PixuliFilePreview> {
  const bytes = await adapter.readFile(path);
  if (bytes.includes(0)) {
    return { text: null, truncated: false };
  }
  const truncated = bytes.byteLength > PIXULI_PREVIEW_LIMIT;
  const slice = truncated ? bytes.slice(0, PIXULI_PREVIEW_LIMIT) : bytes;
  const text = new TextDecoder('utf-8', { fatal: false }).decode(slice);
  const lower = path.toLowerCase();
  if (lower.endsWith('.json')) {
    return { text: previewStructuredText(text), truncated };
  }
  if (lower.endsWith('.jsonl')) {
    const lines = text.split('\n').map(line => {
      if (!line.trim()) return line;
      return previewJsonText(line)?.trimEnd() ?? redactSecretText(line);
    });
    return { text: lines.join('\n'), truncated };
  }
  return { text, truncated };
}
