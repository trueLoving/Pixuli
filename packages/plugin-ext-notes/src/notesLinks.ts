import { parentDirOfPath } from './helpers';
import { relativeMarkdownAssetPath, resolveNoteAssetPath } from './notesAssets';

function encodeRelativePath(path: string, angle: boolean): string {
  return path
    .split('/')
    .map(part => {
      if (part === '.' || part === '..') return part;
      return Array.from(part, char => {
        if (
          char === '%' ||
          char === '#' ||
          char === '?' ||
          char === '\\' ||
          char === '<' ||
          char === '>' ||
          (!angle && (/\s/.test(char) || char === '(' || char === ')'))
        ) {
          return encodeURIComponent(char);
        }
        return char;
      }).join('');
    })
    .join('/');
}

export function rewriteRelativeDestination(
  destination: string,
  fromPath: string,
  toPath: string,
  angle = false,
): string {
  const raw = destination.trim();
  if (
    !raw ||
    parentDirOfPath(fromPath) === parentDirOfPath(toPath) ||
    /^(?:[a-z][a-z\d+.-]*:|\/|#|\?)/i.test(raw)
  ) {
    return destination;
  }
  const resolved = resolveNoteAssetPath(fromPath, raw);
  if (!resolved) return destination;
  const suffixIndex = raw.search(/[?#]/);
  const suffix = suffixIndex >= 0 ? raw.slice(suffixIndex) : '';
  let next = relativeMarkdownAssetPath(toPath, resolved);
  if (raw.startsWith('./') && !next.startsWith('../')) {
    next = `./${next}`;
  }
  return `${encodeRelativePath(next, angle)}${suffix}`;
}

function isEscaped(text: string, index: number): boolean {
  let count = 0;
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i -= 1) count += 1;
  return count % 2 === 1;
}

function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** 移动或复制笔记到其他目录时，保持图片指向原文件 */
export function rewriteNoteLinks(
  markdown: string,
  fromPath: string,
  toPath: string,
): string {
  if (parentDirOfPath(fromPath) === parentDirOfPath(toPath)) return markdown;

  const parts = markdown.split(/(\r\n|\n|\r)/);
  let fence: { char: string; length: number } | null = null;
  const contentLines = new Set<number>();

  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i];
    const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (
        match &&
        match[1][0] === fence.char &&
        match[1].length >= fence.length &&
        !match[2].trim()
      ) {
        fence = null;
      }
      continue;
    }
    if (match) {
      fence = { char: match[1][0], length: match[1].length };
      continue;
    }
    contentLines.add(i);
  }

  const imageReferences = new Set<string>();
  for (const i of contentLines) {
    const line = parts[i];
    const pattern = /!\[([^\]]*)\](?:\[([^\]]*)\])?/g;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null) {
      if (isEscaped(line, match.index)) continue;
      const after = line[pattern.lastIndex];
      if (after === '(' && match[2] === undefined) continue;
      const label = match[2] || match[1];
      if (label) imageReferences.add(normalizeLabel(label));
    }
  }

  const rewrite = (destination: string, angle = false) =>
    rewriteRelativeDestination(destination, fromPath, toPath, angle);

  for (const i of contentLines) {
    let line = parts[i];

    const definition = /^( {0,3}\[([^\]]+)\]:\s*)(<[^>]*>|\S+)(.*)$/.exec(line);
    if (definition) {
      if (imageReferences.has(normalizeLabel(definition[2]))) {
        const dest = definition[3];
        const angle = dest.startsWith('<') && dest.endsWith('>');
        const next = angle
          ? `<${rewrite(dest.slice(1, -1), true)}>`
          : rewrite(dest);
        parts[i] = `${definition[1]}${next}${definition[4]}`;
      }
      continue;
    }

    let out = '';
    let cursor = 0;
    while (cursor < line.length) {
      const char = line[cursor];

      if (char === '`' && !isEscaped(line, cursor)) {
        let endTicks = cursor;
        while (line[endTicks] === '`') endTicks += 1;
        const ticks = line.slice(cursor, endTicks);
        let search = endTicks;
        let closeEnd = -1;
        while (search < line.length) {
          const found = line.indexOf(ticks, search);
          if (found < 0) break;
          let end = found + ticks.length;
          while (line[end] === '`') end += 1;
          if (end - found === ticks.length) {
            closeEnd = end;
            break;
          }
          search = end;
        }
        if (closeEnd >= 0) {
          out += line.slice(cursor, closeEnd);
          cursor = closeEnd;
        } else {
          out += ticks;
          cursor = endTicks;
        }
        continue;
      }

      if (char === '<' && /^<img\b/i.test(line.slice(cursor))) {
        const html = /^<img\b[^>]*>/i.exec(line.slice(cursor));
        if (html) {
          out += html[0].replace(
            /(\s+src\s*=\s*)(["'])(.*?)\2/i,
            (_all, prefix: string, quote: string, src: string) =>
              `${prefix}${quote}${rewrite(src, true)}${quote}`,
          );
          cursor += html[0].length;
          continue;
        }
      }

      if (
        char === '!' &&
        line[cursor + 1] === '[' &&
        !isEscaped(line, cursor)
      ) {
        let close = cursor + 2;
        let depth = 1;
        while (close < line.length && depth > 0) {
          if (line[close] === '\\') {
            close += 2;
            continue;
          }
          if (line[close] === '[') depth += 1;
          if (line[close] === ']') depth -= 1;
          if (depth === 0) break;
          close += 1;
        }
        if (depth === 0 && line[close + 1] === '(') {
          let start = close + 2;
          while (line[start] === ' ' || line[start] === '\t') start += 1;
          let end = start;
          const angle = line[start] === '<';
          if (angle) {
            start += 1;
            end = line.indexOf('>', start);
          } else {
            let parens = 0;
            while (end < line.length) {
              const c = line[end];
              if (c === '\\') {
                end += 2;
                continue;
              }
              if (/\s/.test(c)) break;
              if (c === '(') parens += 1;
              if (c === ')') {
                if (parens === 0) break;
                parens -= 1;
              }
              end += 1;
            }
          }
          if (end >= start) {
            const after = angle ? end + 1 : end;
            const tail = /^\s*(?:(?:"[^"]*"|'[^']*'|\([^)]*\))\s*)?\)/.exec(
              line.slice(after),
            );
            if (tail) {
              out += line.slice(cursor, start);
              out += rewrite(line.slice(start, end), angle);
              cursor = end;
              continue;
            }
          }
        }
      }

      out += char;
      cursor += 1;
    }
    line = out;
    parts[i] = line;
  }

  return parts.join('');
}

export function rewriteNoteBytes(
  bytes: Uint8Array,
  fromPath: string,
  toPath: string,
): Uint8Array {
  const text = new TextDecoder().decode(bytes);
  const next = rewriteNoteLinks(text, fromPath, toPath);
  if (next === text) return bytes;
  const encoded = new TextEncoder().encode(next);
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    const result = new Uint8Array(encoded.length + 3);
    result.set(bytes.slice(0, 3));
    result.set(encoded, 3);
    return result;
  }
  return encoded;
}
