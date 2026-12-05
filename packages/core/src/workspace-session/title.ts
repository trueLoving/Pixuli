/** 从路径或 folderLabel 推导默认标题 */
export function defaultWorkspaceSessionTitle(input: {
  folderLabel?: string;
  rootPath: string;
}): string {
  const label = input.folderLabel?.trim();
  if (label) return label;
  const path = input.rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const segment = path.split('/').filter(Boolean).pop();
  return segment || path || 'Workspace';
}
