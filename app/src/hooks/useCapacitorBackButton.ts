import { useEffect } from 'react';
import { parentLibraryFolderPath } from '@/features/library/libraryNavigation';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { useUIStore } from '../stores/uiStore';
import { isNativeMobile } from '@/platforms/platform';

const OVERLAY_CLOSE_SELECTORS = [
  '.library-search-overlay-backdrop',
  '.asset-preview-modal-overlay .asset-preview-modal-close',
  '.asset-upload-modal-overlay .asset-upload-modal-close',
  '.image-batch-delete-modal-overlay .image-batch-delete-modal-close',
  '.image-crop-modal-overlay .image-crop-modal-close',
].join(', ');

function dismissDomOverlay(): boolean {
  const closeBtn = document.querySelector(
    OVERLAY_CLOSE_SELECTORS,
  ) as HTMLButtonElement | null;
  if (closeBtn) {
    closeBtn.click();
    return true;
  }
  return false;
}

function dismissFilterPanel(): boolean {
  const panel = document.querySelector('.search-filter-panel');
  if (!panel) return false;
  window.dispatchEvent(new CustomEvent('pixuli:closeFilterPanel'));
  return true;
}

/**
 * Android 硬件返回键：先关顶层弹层/抽屉，再交还系统默认行为。
 * REF-512 #150
 */
export function useCapacitorBackButton(): void {
  useEffect(() => {
    if (!isNativeMobile()) return;

    let removed = false;
    let handle: { remove: () => Promise<void> } | undefined;

    void (async () => {
      const { App } = await import('@capacitor/app');
      if (removed) return;

      handle = await App.addListener('backButton', ({ canGoBack }) => {
        const ui = useUIStore.getState();
        const switcher = useWorkspaceSwitcherStore.getState();
        if (switcher.open) {
          switcher.cancel();
          return;
        }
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
        if (ui.showSettingsModal) {
          ui.closeSettingsModal();
          return;
        }
        if (ui.showWorkspaceModal) {
          ui.closeWorkspaceModal();
          return;
        }
        if (dismissDomOverlay()) return;
        if (document.querySelector('.activity-more-sheet')) {
          window.dispatchEvent(new CustomEvent('pixuli:closeActivityMore'));
          return;
        }
        if (
          document.querySelector(
            '.library-path-sheet, .library-folder-sheet, .library-folder-menu',
          )
        ) {
          window.dispatchEvent(new CustomEvent('pixuli:closeLibrarySheets'));
          return;
        }
        if (dismissFilterPanel()) return;
        if (document.querySelector('.asset-inspector--sheet')) {
          window.dispatchEvent(new CustomEvent('pixuli:closeInspectorSheet'));
          return;
        }
        if (document.querySelector('.asset-library-batch')) {
          window.dispatchEvent(new CustomEvent('pixuli:clearLibrarySelection'));
          return;
        }
        if (ui.workspaceExplorerOpen) {
          ui.setWorkspaceExplorerOpen(false);
          return;
        }
        if (ui.mobileSidebarOpen) {
          ui.closeMobileSidebar();
          return;
        }
        const parentFolder = parentLibraryFolderPath(ui.selectedFolderPath);
        if (ui.selectedFolderPath && parentFolder !== ui.selectedFolderPath) {
          ui.setSelectedFolderPath(parentFolder);
          return;
        }
        if (canGoBack) {
          window.history.back();
        } else {
          void App.minimizeApp();
        }
      });
    })();

    return () => {
      removed = true;
      void handle?.remove();
    };
  }, []);
}
