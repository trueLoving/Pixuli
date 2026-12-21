/** 工作区相对路径的通用处理，供 App 与插件共用 */

export function sanitizeWorkspaceFileName(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, '_');
}

export function parentDirOfRelativePath(path: string): string {
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  const slash = normalized.lastIndexOf('/');
  return slash === -1 ? '' : normalized.slice(0, slash);
}

/** 在目录下生成不与 `taken` 冲突的相对路径：`name.ext` → `name-2.ext` … */
export function uniqueRelativePath(
  dir: string,
  fileName: string,
  taken: Set<string>,
): string {
  const safe = sanitizeWorkspaceFileName(fileName);
  const join = (name: string) => (dir ? `${dir}/${name}` : name);
  const first = join(safe);
  if (!taken.has(first)) return first;

  const dot = safe.lastIndexOf('.');
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : '';
  let index = 2;
  let candidate = join(`${stem}-${index}${ext}`);
  while (taken.has(candidate)) {
    index += 1;
    candidate = join(`${stem}-${index}${ext}`);
  }
  return candidate;
}
