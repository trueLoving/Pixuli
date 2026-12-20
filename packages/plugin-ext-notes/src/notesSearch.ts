import { assetDisplayName, fileDisplayName } from './helpers';

export type NoteSearchHit = {
  path: string;
  name: string;
  snippet: string;
  matchedContent: boolean;
};

export function normalizeSearchQuery(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase();
}

export function noteNameMatches(
  query: string,
  name: string,
  path: string,
): boolean {
  const q = normalizeSearchQuery(query);
  if (!q) return false;
  const hay = `${name} ${fileDisplayName(path)} ${path}`.toLowerCase();
  return hay.includes(q);
}

export function contentSnippet(
  content: string,
  query: string,
  radius = 36,
): string {
  const q = normalizeSearchQuery(query);
  const text = String(content ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q || !text) return '';
  const index = text.toLowerCase().indexOf(q);
  if (index < 0) return '';
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + q.length + radius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end)}${suffix}`;
}

export function collectNoteSearchHits(options: {
  query: string;
  paths: string[];
  namesByPath: Record<string, string>;
  contentsByPath?: Record<string, string>;
}): NoteSearchHit[] {
  const query = normalizeSearchQuery(options.query);
  if (!query) return [];
  const hits: NoteSearchHit[] = [];
  for (const path of options.paths) {
    const name = assetDisplayName(path, options.namesByPath[path]);
    const content = options.contentsByPath?.[path] ?? '';
    const nameHit = noteNameMatches(query, name, path);
    const snippet = contentSnippet(content, query);
    if (!nameHit && !snippet) continue;
    hits.push({
      path,
      name,
      snippet: snippet || path,
      matchedContent: Boolean(snippet),
    });
  }
  return hits.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}
