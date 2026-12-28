import {
  WORKSPACE_VIEWS_SCHEMA_VERSION,
  parseWorkspaceViewsState,
  type WorkspaceViewsState,
} from '@/features/workspace/workspaceViews';

export const WORKSPACE_VIEWS_KIND = 'pixuli-workspace-views';

export type WorkspaceViewsFile = {
  kind: typeof WORKSPACE_VIEWS_KIND;
  schemaVersion: typeof WORKSPACE_VIEWS_SCHEMA_VERSION;
  byWorkspaceId: WorkspaceViewsState['byWorkspaceId'];
};

export function stringifyWorkspaceViewsFile(
  state: WorkspaceViewsState,
): string {
  const file: WorkspaceViewsFile = {
    kind: WORKSPACE_VIEWS_KIND,
    schemaVersion: WORKSPACE_VIEWS_SCHEMA_VERSION,
    byWorkspaceId: state.byWorkspaceId,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** 解析 workspace-views.json；也接受旧 localStorage 中带 version 的视图状态。 */
export function parseWorkspaceViewsFileText(
  text: string,
): WorkspaceViewsState | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  if (record.kind !== undefined && record.kind !== WORKSPACE_VIEWS_KIND) {
    return null;
  }
  const version =
    record.schemaVersion !== undefined ? record.schemaVersion : record.version;
  if (version !== WORKSPACE_VIEWS_SCHEMA_VERSION) return null;
  return parseWorkspaceViewsState({
    version: WORKSPACE_VIEWS_SCHEMA_VERSION,
    byWorkspaceId: record.byWorkspaceId,
  });
}
