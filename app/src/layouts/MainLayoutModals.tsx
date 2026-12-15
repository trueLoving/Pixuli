import React, { Suspense, lazy } from 'react';
import { FullScreenLoading, Toaster } from '@/ui';
import { useSuspendLibraryShortcuts } from '@/features/library/useSuspendLibraryShortcuts';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { WebBrowserChrome } from '@/platforms';

const WorkspaceModal = lazy(() =>
  import('@/features/workspace/WorkspaceModal').then(m => ({
    default: m.WorkspaceModal,
  })),
);
const KeyboardHelpIpcBridge = lazy(() =>
  import('@/features/keyboard/KeyboardHelpIpcBridge').then(m => ({
    default: m.KeyboardHelpIpcBridge,
  })),
);
/** D2.15 前隐藏个人配置备份浮层；需要恢复时取消注释并挂载 */
// const UserConfigBackupOverlay = lazy(() =>
//   import('@/features/settings/UserConfigBackupOverlay').then(m => ({
//     default: m.UserConfigBackupOverlay,
//   })),
// );
const WorkspaceSwitcherOverlay = lazy(() =>
  import('@/features/workspace/WorkspaceSwitcherOverlay').then(m => ({
    default: m.WorkspaceSwitcherOverlay,
  })),
);

interface MainLayoutModalsProps {
  showGlobalLoading: boolean;
}

const ModalFallback = () => null;

export const MainLayoutModals: React.FC<MainLayoutModalsProps> = ({
  showGlobalLoading,
}) => {
  const { t } = useI18n();

  const {
    showSettingsModal,
    showWorkspaceModal,
    showSyncDirectionModal,
    closeWorkspaceModal,
  } = useUIStore();
  // 欢迎页选夹时强制不渲染设置/工作区弹窗，避免系统对话框背后残留
  const suppressOverlays = useWorkspaceStore(
    state => state.loading && state.mode === 'unset',
  );
  const showWorkspaceSwitcher = useWorkspaceSwitcherStore(state => state.open);
  const settingsOpen = showSettingsModal && !suppressOverlays;
  const workspaceOpen = showWorkspaceModal && !suppressOverlays;
  useSuspendLibraryShortcuts(
    settingsOpen ||
      workspaceOpen ||
      showSyncDirectionModal ||
      showWorkspaceSwitcher,
  );

  return (
    <>
      <Suspense fallback={<ModalFallback />}>
        <WorkspaceModal
          isOpen={workspaceOpen}
          onClose={closeWorkspaceModal}
          t={t}
        />

        <KeyboardHelpIpcBridge />
        <WorkspaceSwitcherOverlay />
      </Suspense>

      <Toaster />

      <FullScreenLoading
        visible={showGlobalLoading}
        text={showGlobalLoading ? t('app.loadingResources') : undefined}
      />

      <WebBrowserChrome />
    </>
  );
};
