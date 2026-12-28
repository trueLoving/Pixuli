export type ReaderPdfAsset = {
  name: string;
  relativePath: string;
  size: number;
  updatedAt: string;
};

export function isPdfAsset(input: {
  name?: string;
  relativePath?: string;
  mimeType?: string;
}): boolean {
  const mime = input.mimeType?.trim().toLowerCase() ?? '';
  if (mime === 'application/pdf') return true;
  const name = (input.name || input.relativePath || '').toLowerCase();
  return name.endsWith('.pdf');
}

export function listPdfAssets(
  entries: Array<{
    name: string;
    relativePath: string;
    mimeType?: string;
    size?: number;
    updatedAt?: string;
    deletedAt?: string;
  }>,
): ReaderPdfAsset[] {
  return entries
    .filter(entry => !entry.deletedAt && isPdfAsset(entry))
    .map(entry => ({
      name:
        entry.name || entry.relativePath.split('/').pop() || entry.relativePath,
      relativePath: entry.relativePath,
      size: entry.size ?? 0,
      updatedAt: entry.updatedAt ?? '',
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

export function filterPdfAssets(
  assets: ReaderPdfAsset[],
  query: string,
): ReaderPdfAsset[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return assets;
  return assets.filter(
    asset =>
      asset.name.toLowerCase().includes(needle) ||
      asset.relativePath.toLowerCase().includes(needle),
  );
}
