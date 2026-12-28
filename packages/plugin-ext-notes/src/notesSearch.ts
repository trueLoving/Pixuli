import { assetDisplayName, fileDisplayName, stemOf } from './helpers';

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
  const rank = (hit: NoteSearchHit): number => {
    const name = hit.name.toLowerCase();
    const file = fileDisplayName(hit.path).toLowerCase();
    if (
      name === query ||
      file === query ||
      name.replace(/\.md$/i, '') === query ||
      stemOf(hit.path).toLowerCase() === query
    ) {
      return 0;
    }
    if (name.startsWith(query) || file.startsWith(query)) return 1;
    if (name.includes(query) || file.includes(query)) return 2;
    if (hit.path.toLowerCase().includes(query)) return 3;
    return 4;
  };
  return hits.sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh'),
  );
}

export type SearchMatch = { start: number; end: number };

export function findSearchMatches(text: string, query: string): SearchMatch[] {
  const q = normalizeSearchQuery(query);
  if (!q || !text) return [];
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped, 'gi');
  const matches: SearchMatch[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    matches.push({ start: match.index, end: match.index + match[0].length });
  }
  return matches;
}

export function splitSearchMatches(
  text: string,
  query: string,
): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  let cursor = 0;
  for (const match of findSearchMatches(text, query)) {
    if (match.start > cursor) {
      parts.push({ text: text.slice(cursor, match.start), match: false });
    }
    parts.push({ text: text.slice(match.start, match.end), match: true });
    cursor = match.end;
  }
  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), match: false });
  }
  return parts;
}
