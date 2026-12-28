import React from 'react';
import { SettingsActivityView } from '@/features/settings/SettingsActivityView';
import { SyncActivityView } from '@/features/workspace/SyncActivityView';
import { WorkspaceActivityView } from '@/features/workspace/WorkspaceActivityView';
import { WorkspaceFolderTree } from '@/features/workspace/WorkspaceFolderTree';
import { useWideViewport } from '@/hooks/useMobileViewport';
import { ActivityBar } from '@/layouts/ActivityBar';
import { useActivityViews } from '@/plugins/useActivityViews';
import { useUIStore } from '@/stores/uiStore';
import { AppMain } from './AppMain';
import { WorkspaceSessionTabBar } from './WorkspaceSessionTabBar';
import './WorkspaceShell.css';

interface WorkspaceShellProps {
  children: React.ReactNode;
  t: (key: string) => string;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  children,
  t,
}) => {
  const isWide = useWideViewport();
  const workspaceExplorerOpen = useUIStore(
    state => state.workspaceExplorerOpen,
  );
  const currentView = useUIStore(state => state.currentView);
  const activityViews = useActivityViews();
  const pluginView = activityViews.find(view => view.id === currentView);
  const isSettingsView = currentView === 'settings';
  const isSyncView = currentView === 'sync';
  const isWorkspacesView = currentView === 'workspaces';
  const workspaceExplorerCollapsed = useUIStore(
    state => state.workspaceExplorerCollapsed,
  );
  const setWorkspaceExplorerOpen = useUIStore(
    state => state.setWorkspaceExplorerOpen,
  );

  const overlayExplorer = !isWide;
  const showExplorer =
    !isSettingsView &&
    !isSyncView &&
    !isWorkspacesView &&
    !pluginView &&
    (isWide ? !workspaceExplorerCollapsed : workspaceExplorerOpen);
  const PluginView = pluginView?.component;

  return (
    <div className="workspace-shell">
      <ActivityBar t={t} />
      {showExplorer ? <WorkspaceFolderTree overlay={overlayExplorer} /> : null}
      {overlayExplorer && showExplorer ? (
        <button
          type="button"
          className="workspace-explorer-backdrop"
          aria-label={t('workspace.closeExplorer')}
          onClick={() => setWorkspaceExplorerOpen(false)}
        />
      ) : null}
      <div className="workspace-shell-main">
        {isSettingsView ? (
          <AppMain>
            <div className="activity-view-host">
              <SettingsActivityView t={t} />
            </div>
          </AppMain>
        ) : isSyncView ? (
          <AppMain>
            <div className="activity-view-host">
              <SyncActivityView t={t} />
            </div>
          </AppMain>
        ) : isWorkspacesView ? (
          <AppMain>
            <div className="activity-view-host">
              <WorkspaceActivityView t={t} />
            </div>
          </AppMain>
        ) : PluginView ? (
          <AppMain>
            <div className="activity-view-host">
              <PluginView t={t} />
            </div>
          </AppMain>
        ) : (
          <>
            <WorkspaceSessionTabBar t={t} />
            <AppMain>{children}</AppMain>
          </>
        )}
      </div>
    </div>
  );
};
