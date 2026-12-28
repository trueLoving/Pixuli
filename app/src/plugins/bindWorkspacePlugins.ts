import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { setActiveWorkspaceForPlugins } from './workspacePlugins';

type WorkspaceKeyState = Pick<
  ReturnType<typeof useWorkspaceStore.getState>,
  'mode' | 'rootPath'
>;

/**
 * 工作区挂载后返回根路径作为 key，否则 null。
 * 不看 `loading`：普通刷新 / 文件操作也会置 loading，不能借此卸载插件。
 */
export function workspacePluginKey(state: WorkspaceKeyState): string | null {
  return state.mode === 'local' && state.rootPath ? state.rootPath : null;
}

let bound = false;

/** 工作区挂载 / 切换 / 关闭时按 `.pixuli/plugins.json` 启停第三方插件 */
export function bindWorkspacePluginLifecycle(): void {
  if (bound) return;
  bound = true;
  const sync = () =>
    setActiveWorkspaceForPlugins(
      workspacePluginKey(useWorkspaceStore.getState()),
    );
  useWorkspaceStore.subscribe(sync);
  sync();
}
