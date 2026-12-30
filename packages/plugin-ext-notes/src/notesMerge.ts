import type { LocalVault } from '@pixuli/core/vault';
import {
  fileDisplayName,
  joinRelative,
  normalizeRoot,
  parentDirOfPath,
  stemOf,
} from './helpers';

export const DATE_FILE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})\.md$/i;
export const DATE_HEADING_PATTERN = /^##\s+\d{4}-\d{2}-\d{2}\s*$/;
export const MONTH_PATTERN = /^\d{4}-\d{2}$/;

export type MergeSource = {
  path: string;
  heading: string;
  sortKey: string;
};

export type MergeVault = Pick<
  LocalVault,
  'adapter' | 'getByPath' | 'importFile' | 'writeContent' | 'createFolder'
>;

export function parseMonth(raw: unknown): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (!MONTH_PATTERN.test(value)) return null;
  const month = Number(value.slice(5, 7));
  if (month < 1 || month > 12) return null;
  return value;
}

export function dateFromNoteName(name: string): string | null {
  const match = DATE_FILE_PATTERN.exec(fileDisplayName(name));
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

export function latestMonthFromPaths(paths: string[]): string | null {
  const months = paths
    .map(path => dateFromNoteName(path))
    .filter((date): date is string => Boolean(date))
    .map(date => date.slice(0, 7))
    .sort();
  return months.at(-1) ?? null;
}

export function filesInFolder(paths: string[], folder: string): string[] {
  const dir = normalizeRoot(folder);
  return paths.filter(path => parentDirOfPath(path) === dir);
}

/** 收集待合并笔记：有月份时只取该月 `YYYY-MM-DD.md`，否则取该层全部 Markdown */
export function collectMergeSources(
  paths: string[],
  folder: string,
  month?: string | null,
): MergeSource[] {
  const monthValue = parseMonth(month);
  const files = filesInFolder(paths, folder);
  const sources: MergeSource[] = [];
  for (const path of files) {
    const date = dateFromNoteName(path);
    if (monthValue) {
      if (!date || !date.startsWith(`${monthValue}-`)) continue;
      sources.push({ path, heading: date, sortKey: date });
      continue;
    }
    sources.push({
      path,
      heading: date ?? stemOf(path),
      sortKey: date ?? stemOf(path),
    });
  }
  if (monthValue || sources.every(item => dateFromNoteName(item.path))) {
    sources.sort((a, b) => b.sortKey.localeCompare(a.sortKey, 'zh'));
  } else {
    sources.sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'zh'));
  }
  return sources;
}

export function normalizeMergeContent(raw: string, heading: string): string {
  let content = String(raw ?? '')
    .replace(/^\uFEFF/, '')
    .trim();
  if (!content) return '';
  const lines = content.split(/\r?\n/);
  while (lines.length > 0 && !lines[0]?.trim()) lines.shift();
  const first = lines[0]?.trim() ?? '';
  if (
    DATE_HEADING_PATTERN.test(first) ||
    first === `## ${heading}` ||
    first === `# ${heading}`
  ) {
    lines.shift();
    while (lines.length > 0 && !lines[0]?.trim()) lines.shift();
  }
  return lines.join('\n').replace(/\s+$/, '');
}

export function buildMergedMarkdown(
  entries: Array<{ heading: string; content: string }>,
): string {
  const blocks = entries.map(entry => {
    const body = normalizeMergeContent(entry.content, entry.heading);
    return body ? `## ${entry.heading}\n\n${body}` : `## ${entry.heading}`;
  });
  return `${blocks.join('\n\n---\n\n')}\n`;
}

export function defaultMergeTargetFolder(
  sourceFolder: string,
  folders: string[],
): string {
  const source = normalizeRoot(sourceFolder);
  const name = source.split('/').pop() ?? '';
  if (name !== '10-Daily') return source;
  const parent = parentDirOfPath(source);
  const review = joinRelative(parent, '20-Review');
  return folders.map(normalizeRoot).includes(review) ? review : source;
}

export function defaultMergeTitle(
  sourceFolder: string,
  month?: string | null,
): string {
  const parsed = parseMonth(month);
  if (parsed) return parsed;
  const stem = normalizeRoot(sourceFolder).split('/').pop();
  return stem ? `${stem}-merged` : 'merged';
}

export function mergeOutputPath(folder: string, title: string): string {
  const stem = String(title ?? '')
    .replace(/\.md$/i, '')
    .trim();
  return joinRelative(normalizeRoot(folder), `${stem || 'merged'}.md`);
}

function decode(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export async function mergeNotesToFile(options: {
  vault: MergeVault;
  sources: MergeSource[];
  outputPath: string;
  overwrite?: boolean;
}): Promise<{ path: string; count: number }> {
  const { vault, sources, outputPath } = options;
  if (sources.length === 0) {
    throw new Error('No notes to merge');
  }
  const filtered = sources.filter(item => item.path !== outputPath);
  if (filtered.length === 0) {
    throw new Error('No notes to merge');
  }
  const entries = [];
  for (const source of filtered) {
    entries.push({
      heading: source.heading,
      content: decode(await vault.adapter.readFile(source.path)),
    });
  }
  const markdown = buildMergedMarkdown(entries);
  const dir = parentDirOfPath(outputPath);
  if (dir) await vault.createFolder(dir);
  const existing = await vault.getByPath(outputPath);
  if (existing && !existing.deletedAt) {
    if (!options.overwrite) {
      throw new Error(`File already exists: ${outputPath}`);
    }
    await vault.writeContent(outputPath, encode(markdown));
  } else {
    await vault.adapter.writeFile(outputPath, encode(markdown));
    await vault.importFile(outputPath, outputPath, {
      name: fileDisplayName(outputPath),
      mimeType: 'text/markdown',
      syncState: 'local-only',
    });
  }
  return { path: outputPath, count: filtered.length };
}
