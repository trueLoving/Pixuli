import { useEffect } from 'react';
import { useWorkspaceViewStore } from '@/features/workspace/workspaceViewStore';
import { useUIStore } from '@/stores/uiStore';

/** 将资源管理器当前路径写回活动视图页签 */
export function useWorkspaceViewFolderSync() {
  const selectedFolderPath = useUIStore(state => state.selectedFolderPath);
  const workspaceId = useWorkspaceViewStore(state => state.workspaceId);
  const syncActiveFolderPath = useWorkspaceViewStore(
    state => state.syncActiveFolderPath,
  );

  useEffect(() => {
    if (!workspaceId) return;
    syncActiveFolderPath(selectedFolderPath);
  }, [selectedFolderPath, workspaceId, syncActiveFolderPath]);
}
