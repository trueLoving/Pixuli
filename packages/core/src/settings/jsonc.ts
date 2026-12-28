/**
 * JSONC：允许 // 与 /* *\/ 注释，以及对象、数组末尾的逗号。
 * 注释和尾逗号替换为空格，保留字符位置，便于按原文修改。
 */

function isWhitespace(char: string): boolean {
  return char === ' ' || char === '\n' || char === '\r' || char === '\t';
}

/** 去掉注释和尾逗号，返回可交给 JSON.parse 的文本；长度与原文一致 */
export function stripJsonc(text: string): string {
  const chars = text.split('');
  let inString = false;
  let escaped = false;

  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }

    if (char === '/' && chars[i + 1] === '/') {
      while (i < chars.length && chars[i] !== '\n') {
        chars[i] = ' ';
        i += 1;
      }
      i -= 1;
      continue;
    }

    if (char === '/' && chars[i + 1] === '*') {
      chars[i] = ' ';
      chars[i + 1] = ' ';
      i += 2;
      while (i < chars.length && !(chars[i] === '*' && chars[i + 1] === '/')) {
        if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
        i += 1;
      }
      if (i < chars.length) {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        i += 1;
      }
    }
  }

  // 尾逗号：逗号之后只有空白，然后是 } 或 ]
  inString = false;
  escaped = false;
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char !== ',') continue;
    let j = i + 1;
    while (j < chars.length && isWhitespace(chars[j])) j += 1;
    if (chars[j] === '}' || chars[j] === ']') chars[i] = ' ';
  }

  return chars.join('');
}

export function parseJsonc(text: string): unknown {
  return JSON.parse(stripJsonc(text)) as unknown;
}

type Member = {
  key: string;
  keyStart: number;
  valueStart: number;
  valueEnd: number;
  /** 该成员前的逗号位置；第一个成员为 -1 */
  commaBefore: number;
  /** 该成员后的逗号位置；最后一个成员为 -1 */
  commaAfter: number;
};

function skipTrivia(text: string, index: number): number {
  let i = index;
  while (i < text.length) {
    if (isWhitespace(text[i])) {
      i += 1;
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        i += 1;
      }
      i += 2;
      continue;
    }
    break;
  }
  return i;
}

function scanStringEnd(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === '"') return i + 1;
    i += 1;
  }
  return text.length;
}

function scanValueEnd(text: string, start: number): number {
  const first = text[start];
  if (first === '"') return scanStringEnd(text, start);
  if (first === '{' || first === '[') {
    const stack: string[] = [first];
    let i = start + 1;
    while (i < text.length && stack.length > 0) {
      const char = text[i];
      if (char === '"') {
        i = scanStringEnd(text, i);
        continue;
      }
      if (char === '/' && text[i + 1] === '/') {
        while (i < text.length && text[i] !== '\n') i += 1;
        continue;
      }
      if (char === '/' && text[i + 1] === '*') {
        i += 2;
        while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
          i += 1;
        }
        i += 2;
        continue;
      }
      if (char === '{' || char === '[') stack.push(char);
      if (char === '}' || char === ']') stack.pop();
      i += 1;
    }
    return i;
  }
  let i = start;
  while (
    i < text.length &&
    text[i] !== ',' &&
    text[i] !== '}' &&
    text[i] !== ']' &&
    !(text[i] === '/' && (text[i + 1] === '/' || text[i + 1] === '*'))
  ) {
    i += 1;
  }
  while (i > start && isWhitespace(text[i - 1])) i -= 1;
  return i;
}

function scanTopLevel(text: string): {
  open: number;
  close: number;
  members: Member[];
} | null {
  const open = skipTrivia(text, 0);
  if (text[open] !== '{') return null;
  const members: Member[] = [];
  let i = open + 1;
  let commaBefore = -1;

  while (i < text.length) {
    i = skipTrivia(text, i);
    if (text[i] === '}') {
      return { open, close: i, members };
    }
    if (text[i] === ',') {
      commaBefore = i;
      i += 1;
      continue;
    }
    if (text[i] !== '"') return null;
    const keyStart = i;
    const keyEnd = scanStringEnd(text, i);
    let key: string;
    try {
      key = JSON.parse(text.slice(keyStart, keyEnd)) as string;
    } catch {
      return null;
    }
    i = skipTrivia(text, keyEnd);
    if (text[i] !== ':') return null;
    const valueStart = skipTrivia(text, i + 1);
    const valueEnd = scanValueEnd(text, valueStart);
    const member: Member = {
      key,
      keyStart,
      valueStart,
      valueEnd,
      commaBefore,
      commaAfter: -1,
    };
    members.push(member);
    commaBefore = -1;
    i = skipTrivia(text, valueEnd);
    if (text[i] === ',') {
      member.commaAfter = i;
      commaBefore = i;
      i += 1;
    }
  }
  return null;
}

function formatValue(value: unknown, indent: string): string {
  return JSON.stringify(value, null, 2).replace(/\n/g, `\n${indent}`);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 按新对象更新原文中的顶层键，保留未改动部分的注释和格式。
 * 原文无法解析为对象时，返回格式化后的新 JSON。
 */
export function applyJsoncObject(
  original: string | null | undefined,
  next: Record<string, unknown>,
): string {
  const fallback = `${JSON.stringify(next, null, 2)}\n`;
  if (!original) return fallback;

  let parsed: unknown;
  try {
    parsed = parseJsonc(original);
  } catch {
    return fallback;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fallback;
  }
  const previous = parsed as Record<string, unknown>;
  const scanned = scanTopLevel(original);
  if (!scanned) return fallback;

  type Edit = { start: number; end: number; text: string };
  const edits: Edit[] = [];
  const present = new Set(scanned.members.map(member => member.key));

  for (const member of scanned.members) {
    if (!(member.key in next)) {
      // 删除成员：连同相邻逗号
      if (member.commaAfter !== -1) {
        edits.push({
          start: member.keyStart,
          end: member.commaAfter + 1,
          text: '',
        });
      } else if (member.commaBefore !== -1) {
        edits.push({
          start: member.commaBefore,
          end: member.valueEnd,
          text: '',
        });
      } else {
        edits.push({ start: member.keyStart, end: member.valueEnd, text: '' });
      }
      continue;
    }
    if (!sameValue(previous[member.key], next[member.key])) {
      const lineStart = original.lastIndexOf('\n', member.keyStart) + 1;
      const indent = /^[ \t]*/.exec(original.slice(lineStart))?.[0] ?? '';
      edits.push({
        start: member.valueStart,
        end: member.valueEnd,
        text: formatValue(next[member.key], indent),
      });
    }
  }

  const added = Object.keys(next).filter(key => !present.has(key));
  if (added.length > 0) {
    const body = added
      .map(key => `  ${JSON.stringify(key)}: ${formatValue(next[key], '  ')}`)
      .join(',\n');
    const last = scanned.members[scanned.members.length - 1];
    const keptLast = last && last.key in next;
    if (last && keptLast && last.commaAfter === -1) {
      edits.push({ start: last.valueEnd, end: last.valueEnd, text: ',' });
    } else if (last && !keptLast) {
      // 最后一个成员被删除时，其前逗号已删除；新成员接在剩余内容后
    }
    const prefix = scanned.members.some(member => member.key in next)
      ? '\n'
      : '\n';
    const needsLeadingComma =
      last != null &&
      !(last.key in next) &&
      scanned.members.some(
        (member, index) =>
          index < scanned.members.length - 1 && member.key in next,
      ) &&
      last.commaBefore === -1;
    edits.push({
      start: scanned.close,
      end: scanned.close,
      text: `${needsLeadingComma ? ',' : ''}${prefix}${body}\n`,
    });
  }

  edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let output = original;
  for (const edit of edits) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }

  try {
    const check = parseJsonc(output);
    if (JSON.stringify(check) !== JSON.stringify(next)) {
      // 键顺序可以不同，按内容比较
      if (!check || typeof check !== 'object') return fallback;
      const result = check as Record<string, unknown>;
      const keys = new Set([...Object.keys(result), ...Object.keys(next)]);
      for (const key of keys) {
        if (!sameValue(result[key], next[key])) return fallback;
      }
    }
  } catch {
    return fallback;
  }
  return output.endsWith('\n') ? output : `${output}\n`;
}
