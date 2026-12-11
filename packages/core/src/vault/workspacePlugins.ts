import { WORKSPACE_PATHS } from './paths';
import type { WorkspaceAdapter } from './types';
import { decodeJson, encodeJson, nowIso } from './utils';

export const WORKSPACE_PLUGINS_VERSION = 1 as const;

/** `.pixuli/plugins.json`：本工作区启用的第三方插件（永不同步） */
export interface WorkspacePluginsFile {
  version: typeof WORKSPACE_PLUGINS_VERSION;
  enabled: string[];
  updatedAt: string;
}

/** 插件 id 只能作为单层目录名，防止穿出 `.pixuli/plugins/` */
export function isSafePluginDataId(pluginId: string): boolean {
  return (
    pluginId.length > 0 &&
    pluginId !== '.' &&
    pluginId !== '..' &&
    !/[\\/]/.test(pluginId)
  );
}

export function workspacePluginDataPath(pluginId: string): string {
  if (!isSafePluginDataId(pluginId)) {
    throw new Error(`Invalid plugin id: ${pluginId}`);
  }
  return `${WORKSPACE_PATHS.pluginDataDir}/${pluginId}/data.json`;
}

/** 文件不存在时返回 null（调用方可据此做一次性迁移） */
export async function readWorkspacePlugins(
  adapter: WorkspaceAdapter,
): Promise<string[] | null> {
  if (!(await adapter.exists(WORKSPACE_PATHS.plugins))) {
    return null;
  }
  try {
    const parsed = decodeJson<Partial<WorkspacePluginsFile>>(
      await adapter.readFile(WORKSPACE_PATHS.plugins),
    );
    if (!Array.isArray(parsed.enabled)) {
      return [];
    }
    return [
      ...new Set(
        parsed.enabled.filter(
          (id): id is string => typeof id === 'string' && id.length > 0,
        ),
      ),
    ];
  } catch {
    return [];
  }
}

export async function writeWorkspacePlugins(
  adapter: WorkspaceAdapter,
  enabled: Iterable<string>,
): Promise<void> {
  const payload: WorkspacePluginsFile = {
    version: WORKSPACE_PLUGINS_VERSION,
    enabled: [...new Set(enabled)].sort(),
    updatedAt: nowIso(),
  };
  await adapter.writeFile(WORKSPACE_PATHS.plugins, encodeJson(payload));
}

export async function readWorkspacePluginData(
  adapter: WorkspaceAdapter,
  pluginId: string,
): Promise<unknown | null> {
  const path = workspacePluginDataPath(pluginId);
  if (!(await adapter.exists(path))) {
    return null;
  }
  try {
    return decodeJson<unknown>(await adapter.readFile(path));
  } catch {
    return null;
  }
}

export async function writeWorkspacePluginData(
  adapter: WorkspaceAdapter,
  pluginId: string,
  data: unknown,
): Promise<void> {
  await adapter.writeFile(workspacePluginDataPath(pluginId), encodeJson(data));
}
