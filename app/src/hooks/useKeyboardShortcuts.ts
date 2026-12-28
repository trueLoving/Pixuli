import { useEffect } from 'react';
import { keyboardManager } from '@/ui';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { useUIStore } from '@/stores/uiStore';
import { createKeyboardShortcuts } from './keyboardShortcuts';

/**
 * 键盘快捷键管理 hooks
 */
export function useKeyboardShortcuts(
  t: (key: string) => string,
  showSettingsModal: boolean,
  handleCloseSettingsModal: () => void,
) {
  useEffect(() => {
    const shortcuts = createKeyboardShortcuts(t);
    keyboardManager.registerBatch(shortcuts);

    const handleCloseModals = () => {
      const switcher = useWorkspaceSwitcherStore.getState();
      if (switcher.open) {
        switcher.cancel();
        return;
      }
      const ui = useUIStore.getState();
      if (ui.showKeyboardHelp) {
        ui.closeKeyboardHelp();
        return;
      }
      if (ui.showUserConfigBackup) {
        ui.closeUserConfigBackup();
        return;
      }
      if (ui.showSyncDirectionModal || ui.currentView === 'sync') {
        useWorkspaceStore.getState().handleSyncViewBack();
        return;
      }
      if (showSettingsModal) handleCloseSettingsModal();
    };

    window.addEventListener('closeModals', handleCloseModals);

    return () => {
      shortcuts.forEach(shortcut => keyboardManager.unregister(shortcut));
      window.removeEventListener('closeModals', handleCloseModals);
    };
  }, [t, showSettingsModal, handleCloseSettingsModal]);
}
