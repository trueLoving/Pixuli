import React, { Suspense, lazy } from 'react';
import { FullScreenLoading, Toaster } from '@/ui';
import { KeyboardHelpOverlay } from '@/features/keyboard/KeyboardHelpOverlay';
import { useSuspendLibraryShortcuts } from '@/features/library/useSuspendLibraryShortcuts';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSwitcherStore } from '@/features/workspace/workspaceSwitcherStore';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { WebBrowserChrome } from '@/platforms';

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
    showKeyboardHelp,
  } = useUIStore();
  // 欢迎页选夹时强制不把设置/工作区当「占用主界面」以外的遮罩处理
  const suppressOverlays = useWorkspaceStore(
    state => state.loading && state.mode === 'unset',
  );
  const showWorkspaceSwitcher = useWorkspaceSwitcherStore(state => state.open);
  const settingsOpen = showSettingsModal && !suppressOverlays;
  const workspacesOpen = showWorkspaceModal && !suppressOverlays;
  useSuspendLibraryShortcuts(
    settingsOpen ||
      workspacesOpen ||
      showSyncDirectionModal ||
      showKeyboardHelp ||
      showWorkspaceSwitcher,
  );

  return (
    <>
      <KeyboardHelpOverlay />
      <Suspense fallback={<ModalFallback />}>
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
