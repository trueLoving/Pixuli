import {
  fileDisplayName,
  joinRelative,
  parentDirOfPath,
  sanitizeNoteTitle,
} from './helpers';

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

export function isRemoteOrInlineUrl(src: string): boolean {
  return /^(?:https?:|data:|blob:|mailto:)/i.test(src.trim());
}

export function guessImageMimeType(fileName: string, fallback = ''): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.avif')) return 'image/avif';
  return fallback || 'application/octet-stream';
}

export function noteImageFileName(rawName: string, mimeType = ''): string {
  const base = fileDisplayName(rawName).trim() || 'image';
  const sanitized = sanitizeNoteTitle(base.replace(/\.[^.]+$/, '')) || 'image';
  const extMatch = /\.[a-z0-9]+$/i.exec(base);
  let ext = extMatch?.[0]?.toLowerCase() ?? '';
  if (!IMAGE_EXT.test(ext)) {
    if (mimeType.includes('jpeg')) ext = '.jpg';
    else if (mimeType.includes('png')) ext = '.png';
    else if (mimeType.includes('gif')) ext = '.gif';
    else if (mimeType.includes('webp')) ext = '.webp';
    else if (mimeType.includes('svg')) ext = '.svg';
    else ext = '.png';
  }
  return `${sanitized}${ext}`;
}

export function uniqueAssetPath(
  dir: string,
  fileName: string,
  existingPaths: Iterable<string>,
): string {
  const taken = new Set(
    [...existingPaths].map(path => String(path).replace(/\\/g, '/')),
  );
  const safe = noteImageFileName(fileName);
  const stem = safe.replace(/\.[^.]+$/, '');
  const ext = safe.slice(stem.length);
  let path = joinRelative(dir, safe);
  let n = 2;
  while (taken.has(path)) {
    path = joinRelative(dir, `${stem}-${n}${ext}`);
    n += 1;
  }
  return path;
}

/** Markdown 里相对当前笔记的路径 */
export function relativeMarkdownAssetPath(
  notePath: string,
  assetPath: string,
): string {
  const noteDir = parentDirOfPath(notePath);
  const asset = String(assetPath ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!noteDir) return asset;
  if (parentDirOfPath(asset) === noteDir) return fileDisplayName(asset);
  const from = noteDir.split('/').filter(Boolean);
  const to = asset.split('/').filter(Boolean);
  let i = 0;
  while (i < from.length && i < to.length && from[i] === to[i]) i += 1;
  const up = from.slice(i).map(() => '..');
  return [...up, ...to.slice(i)].join('/') || fileDisplayName(asset);
}

/** 把笔记内相对图片路径解析成工作区相对路径 */
export function resolveNoteAssetPath(
  notePath: string,
  src: string,
): string | null {
  const raw = String(src ?? '').trim();
  if (!raw || isRemoteOrInlineUrl(raw) || raw.startsWith('#')) return null;
  let decoded = raw.split('#')[0]?.split('?')[0] ?? raw;
  try {
    decoded = decodeURI(decoded);
  } catch {
    // keep raw
  }
  decoded = decoded.replace(/\\/g, '/');
  if (decoded.startsWith('/')) {
    const absolute = decoded.replace(/^\/+/, '');
    return absolute || null;
  }
  const parts = [
    ...parentDirOfPath(notePath).split('/').filter(Boolean),
    ...decoded.replace(/^\.\//, '').split('/'),
  ];
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (stack.length === 0) return null;
      stack.pop();
      continue;
    }
    stack.push(part);
  }
  return stack.join('/') || null;
}
