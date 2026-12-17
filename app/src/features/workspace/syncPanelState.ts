import type { SyncPanelState } from '@/features/workspace/workspaceStoreTypes';

/** 同步面板回到「选方向」的空会话 */
export function createEmptySyncPanelState(): SyncPanelState {
  return {
    step: 'choose',
    direction: null,
    preview: null,
    previewLoading: false,
    previewError: null,
    outcome: null,
  };
}
