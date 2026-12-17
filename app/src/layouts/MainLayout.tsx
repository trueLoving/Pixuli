/**
 * 主布局组件
 * 包含侧边栏、主内容区域和所有弹窗组件
 */

import type { AppMainLayoutProps } from '@/hooks/useAppOrchestration';
import React, { useEffect } from 'react';
import { SettingsActivityView } from '@/features/settings/SettingsActivityView';
import { SyncActivityView } from '@/features/workspace/SyncActivityView';
import { WorkspaceActivityView } from '@/features/workspace/WorkspaceActivityView';
import { useRouteSync } from '@/hooks/useRouteSync';
import { useI18n } from '@/i18n/useI18n';
import { useSourceSelection } from '@/features/library/useSourceSelection';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useUIStore } from '@/stores/uiStore';
import { MainLayoutModals } from './MainLayoutModals';
import { AppMain } from './AppMain';
import { AppSidebar } from './AppSidebar';
import { WorkspaceShell } from './WorkspaceShell';
import { WorkspaceWelcomeScreen } from './WorkspaceWelcomeScreen';
import './WorkspaceShell.css';

interface MainLayoutProps extends AppMainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  sidebarSources,
  selectedSourceId,
  onSourceSelect,
  onSourceEdit,
  onSourceDelete,
  hasConfig,
  onAddSource,
}) => {
  const { t } = useI18n();
  const { loading } = useSourceSelection();
  const workspaceMode = useWorkspaceStore(state => state.mode);
  const workspaceLoading = useWorkspaceStore(state => state.loading);
  const needsWorkspaceSetup = useWorkspaceStore(
    state => state.needsWorkspaceSetup,
  );
  const localActive = isWorkspaceAvailable() && workspaceMode === 'local';
  const workspacePlatform = isWorkspaceAvailable();
  const showGlobalLoading = localActive ? workspaceLoading : loading;
  const currentView = useUIStore(state => state.currentView);
  const settingsViewOpen = currentView === 'settings';
  const syncViewOpen = currentView === 'sync';
  const workspacesViewOpen = currentView === 'workspaces';

  useRouteSync();

  // 含选文件夹过程中的 loading：勿切到侧栏布局，否则系统选夹对话框背后会闪出设置/资源库
  const awaitingWorkspaceSetup = workspacePlatform && needsWorkspaceSetup();

  // 欢迎页选夹 loading 时收起设置/管理工作区，避免系统对话框背后残留
  useEffect(() => {
    if (!awaitingWorkspaceSetup || !workspaceLoading) return;
    const ui = useUIStore.getState();
    if (ui.showSettingsModal) ui.closeSettingsModal();
    if (ui.showWorkspaceModal) ui.closeWorkspaceModal();
  }, [awaitingWorkspaceSetup, workspaceLoading]);

  const modals = <MainLayoutModals showGlobalLoading={showGlobalLoading} />;

  if (awaitingWorkspaceSetup) {
    return (
      <div
        className="flex overflow-hidden min-h-0 h-screen max-h-screen flex-col"
        style={{
          height: '100dvh',
          maxHeight: '100dvh',
          backgroundColor: 'var(--app-theme-background-primary, #ffffff)',
        }}
      >
        {settingsViewOpen ? (
          <div className="activity-view-host min-h-0 flex-1">
            <SettingsActivityView t={t} />
          </div>
        ) : workspacesViewOpen ? (
          <div className="activity-view-host min-h-0 flex-1">
            <WorkspaceActivityView t={t} />
          </div>
        ) : (
          <WorkspaceWelcomeScreen />
        )}
        {modals}
      </div>
    );
  }

  if (workspacePlatform && localActive) {
    return (
      <div
        className="flex overflow-hidden min-h-0 h-screen max-h-screen"
        style={{
          height: '100dvh',
          maxHeight: '100dvh',
          backgroundColor: 'var(--app-theme-background-primary, #ffffff)',
        }}
      >
        <WorkspaceShell t={t}>{children}</WorkspaceShell>
        {modals}
      </div>
    );
  }

  return (
    <div
      className="flex overflow-hidden min-h-0 h-screen max-h-screen"
      style={{
        height: '100dvh',
        maxHeight: '100dvh',
        backgroundColor: 'var(--app-theme-background-primary, #ffffff)',
      }}
    >
      <AppSidebar
        sidebarSources={sidebarSources}
        selectedSourceId={selectedSourceId}
        onSourceSelect={onSourceSelect}
        onSourceEdit={onSourceEdit}
        onSourceDelete={onSourceDelete}
        hasConfig={hasConfig}
        onAddSource={onAddSource}
        t={t}
      />

      {settingsViewOpen ? (
        <AppMain>
          <div className="activity-view-host">
            <SettingsActivityView t={t} />
          </div>
        </AppMain>
      ) : syncViewOpen ? (
        <AppMain>
          <div className="activity-view-host">
            <SyncActivityView t={t} />
          </div>
        </AppMain>
      ) : workspacesViewOpen ? (
        <AppMain>
          <div className="activity-view-host">
            <WorkspaceActivityView t={t} />
          </div>
        </AppMain>
      ) : (
        <AppMain>{children}</AppMain>
      )}

      {modals}
    </div>
  );
};
