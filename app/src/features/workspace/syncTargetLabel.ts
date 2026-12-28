import {
  getRepoConfigFromSource,
  type StoredSourceEntry,
} from '@pixuli/core/sources';
import { getStoragePluginDisplayName } from '@pixuli/core/plugins';
import { storageRegistry } from '@/storage/registry';

/** 当前同步目标的展示名。仓库在设置里指定，菜单只用来说明。 */
export function formatSyncTargetLabel(
  source: StoredSourceEntry | null | undefined,
  emptyLabel: string,
): string {
  if (!source) {
    return emptyLabel;
  }
  const repo = getRepoConfigFromSource(source);
  // 显示名来自存储插件 manifest；未注册时显示插件 id
  const typeLabel = getStoragePluginDisplayName(
    storageRegistry,
    source.pluginId,
  );
  if (!repo.owner && !repo.repo) {
    return typeLabel;
  }
  return `${typeLabel} ${repo.owner}/${repo.repo}`;
}
