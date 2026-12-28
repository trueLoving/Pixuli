import type { AssetItem } from '@pixuli/core/types';
import { getAssetKind } from '@/features/library/utils/assetKind';
import { startPluginRuntime } from './runtime';
import {
  uiRegistry,
  type KindActionContribution,
  type KindEditorContribution,
  type KindProcessContribution,
  type KindUiMatchInput,
} from './uiRegistry';

function matchInput(asset: Pick<AssetItem, 'name' | 'type'>): KindUiMatchInput {
  return {
    name: asset.name,
    mimeType: asset.type,
    kind: getAssetKind(asset),
  };
}

/** 当前资源是否有内容编辑贡献（原地改原文件；Inspector 入口用） */
export function resolveKindEditor(
  asset: Pick<AssetItem, 'name' | 'type'>,
): KindEditorContribution | undefined {
  startPluginRuntime();
  return uiRegistry.resolveEditor(matchInput(asset));
}

/** 当前资源是否有变换处理贡献（产旁路新文件：裁剪/压缩等） */
export function resolveKindProcess(
  asset: Pick<AssetItem, 'name' | 'type'>,
): KindProcessContribution | undefined {
  startPluginRuntime();
  return uiRegistry.resolveProcess(matchInput(asset));
}

export function hasKindEditor(
  asset: Pick<AssetItem, 'name' | 'type'>,
): boolean {
  return Boolean(resolveKindEditor(asset));
}

export function hasKindProcess(
  asset: Pick<AssetItem, 'name' | 'type'>,
): boolean {
  return Boolean(resolveKindProcess(asset));
}

export function getKindAction(id: string): KindActionContribution | undefined {
  startPluginRuntime();
  return uiRegistry.getKindAction(id);
}

/** 单选：插件贡献的全部类型操作（数量由插件决定） */
export function listKindActionsForAsset(
  asset: Pick<AssetItem, 'name' | 'type'>,
): KindActionContribution[] {
  startPluginRuntime();
  return uiRegistry.listKindActions(matchInput(asset), 'single');
}

/**
 * 多选：合并各资源上 selection 含 multiple/both 的动作；
 * 同一 action id 只出现一次。
 */
export function listKindActionsForAssets(
  assets: readonly Pick<AssetItem, 'name' | 'type'>[],
): KindActionContribution[] {
  startPluginRuntime();
  const byId = new Map<string, KindActionContribution>();
  for (const asset of assets) {
    for (const action of uiRegistry.listKindActions(
      matchInput(asset),
      'multiple',
    )) {
      if (!byId.has(action.id)) byId.set(action.id, action);
    }
  }
  return [...byId.values()].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id),
  );
}

export function assetsMatchingKindAction(
  assets: readonly AssetItem[],
  action: KindActionContribution,
): AssetItem[] {
  return assets.filter(asset => action.match(matchInput(asset)));
}
