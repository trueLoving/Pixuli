import type { SyncPanelStep } from '@/features/workspace/workspaceStoreTypes';

export type SyncViewBackAction =
  | 'backToChoose'
  | 'dismissResult'
  | 'closeModalOnly'
  | 'closePanel';

/**
 * Esc / 系统返回在同步 Activity 上的决策（不含 store 副作用）。
 * 预览 → 选方向；结果 → 关掉结果；进行中 → 仅关 Modal；否则离开同步视图。
 */
export function resolveSyncViewBackAction(
  step: SyncPanelStep,
  syncing: boolean,
): SyncViewBackAction {
  if (step === 'preview' && !syncing) {
    return 'backToChoose';
  }
  if (step === 'result') {
    return 'dismissResult';
  }
  if (step === 'running') {
    return 'closeModalOnly';
  }
  return 'closePanel';
}
