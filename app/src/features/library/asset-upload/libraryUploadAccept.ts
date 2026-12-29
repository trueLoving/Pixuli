/** 超过该大小仍可写入本机，但同步到远端时可能失败。 */
export const LARGE_LIBRARY_UPLOAD_WARN_BYTES = 50 * 1024 * 1024;

export const LARGE_LIBRARY_UPLOAD_WARN_LABEL = '50 MB';

function uploadRelativePath(file: File): string {
  const relative = file.webkitRelativePath?.trim();
  return relative || file.name;
}

function isHiddenOrReservedSegment(segment: string): boolean {
  return (
    !segment || segment === '.' || segment === '..' || segment.startsWith('.')
  );
}

/** 工作区可入库：任意非隐藏文件；点文件与 `.pixuli` / `.git` / `.metadata` 等路径段拒绝。 */
export function isUploadableLibraryFile(file: File): boolean {
  const relative = uploadRelativePath(file).replace(/\\/g, '/');
  const segments = relative.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  return segments.every(segment => !isHiddenOrReservedSegment(segment));
}

export function filterUploadableLibraryFiles(files: File[]): {
  accepted: File[];
  rejected: File[];
} {
  const accepted: File[] = [];
  const rejected: File[] = [];
  for (const file of files) {
    if (isUploadableLibraryFile(file)) {
      accepted.push(file);
    } else {
      rejected.push(file);
    }
  }
  return { accepted, rejected };
}

export function filesOverUploadWarnSize(
  files: File[],
  limitBytes = LARGE_LIBRARY_UPLOAD_WARN_BYTES,
): File[] {
  return files.filter(file => file.size > limitBytes);
}
