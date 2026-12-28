export const WORKSPACE_MODE_KIND = 'pixuli-workspace-mode';
export const WORKSPACE_MODE_SCHEMA_VERSION = 1 as const;

export type PersistedWorkspaceMode = 'local';

export function stringifyWorkspaceModeFile(
  mode: PersistedWorkspaceMode | null,
): string {
  return `${JSON.stringify(
    {
      kind: WORKSPACE_MODE_KIND,
      schemaVersion: WORKSPACE_MODE_SCHEMA_VERSION,
      mode,
    },
    null,
    2,
  )}\n`;
}

/** 解析 workspace-mode.json。无法识别时返回 undefined。 */
export function parseWorkspaceModeFileText(
  text: string,
): PersistedWorkspaceMode | null | undefined {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  if (record.kind !== undefined && record.kind !== WORKSPACE_MODE_KIND) {
    return undefined;
  }
  if (record.schemaVersion !== WORKSPACE_MODE_SCHEMA_VERSION) return undefined;
  if (record.mode === null) return null;
  if (record.mode === 'local') return 'local';
  return undefined;
}
