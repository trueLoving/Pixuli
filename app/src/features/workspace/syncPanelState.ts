import type { SyncPanelState } from '@/features/workspace/workspaceStoreTypes';
import type { SyncPullMode } from '@pixuli/core/vault';

/** 同步面板回到「选方向」的空会话 */
export function createEmptySyncPanelState(): SyncPanelState {
  return {
    step: 'choose',
    direction: null,
    preview: null,
    previewLoading: false,
    previewError: null,
    outcome: null,
    pullMode: 'lazy',
  };
}

/** 在现有会话上打补丁（保留 pullMode 等未覆盖字段） */
export function patchSyncPanel(
  current: SyncPanelState | null | undefined,
  patch: Partial<SyncPanelState> & Pick<SyncPanelState, 'step'>,
): SyncPanelState {
  return {
    ...(current ?? createEmptySyncPanelState()),
    ...patch,
  };
}

export function setSyncPanelPullMode(
  current: SyncPanelState | null | undefined,
  pullMode: SyncPullMode,
): SyncPanelState {
  return patchSyncPanel(current, {
    step: current?.step ?? 'choose',
    pullMode,
  });
}

/** 确认同步时用预览里的当次选择；没有面板选择再回落默认 */
export function resolveSyncRunPullMode(
  panel: Pick<SyncPanelState, 'pullMode'> | null | undefined,
  fallback: SyncPullMode,
): SyncPullMode {
  return panel?.pullMode === 'all-dirty' || panel?.pullMode === 'lazy'
    ? panel.pullMode
    : fallback;
}
