import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { workspacePluginKey } from '@/plugins/bindWorkspacePlugins';
import {
  recomputeLayeredSettings,
  setActiveWorkspaceForLayeredSettings,
} from './layeredSettings';
import { setUserSettingsChangeListener } from './userShellSettings';

let bound = false;

/** 工作区挂载 / 切换 / 关闭时加载 `.pixuli/settings.json` 并重算合并 */
export function bindLayeredSettingsLifecycle(): void {
  if (bound) return;
  bound = true;
  const sync = () =>
    setActiveWorkspaceForLayeredSettings(
      workspacePluginKey(useWorkspaceStore.getState()),
    );
  useWorkspaceStore.subscribe(sync);
  setUserSettingsChangeListener(recomputeLayeredSettings);
  recomputeLayeredSettings();
  sync();
}
