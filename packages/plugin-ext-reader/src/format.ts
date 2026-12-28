export function formatReaderText(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] == null ? '' : String(params[key]),
  );
}

export function clampPage(page: number, total: number): number {
  if (total <= 0) return 1;
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(Math.floor(page), 1), total);
}
