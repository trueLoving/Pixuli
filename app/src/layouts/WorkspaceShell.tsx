import React from 'react';
import { WorkspaceFolderTree } from '@/features/workspace/WorkspaceFolderTree';
import { useWideViewport } from '@/hooks/useMobileViewport';
import { ActivityBar } from '@/layouts/ActivityBar';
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
  const workspaceExplorerCollapsed = useUIStore(
    state => state.workspaceExplorerCollapsed,
  );
  const setWorkspaceExplorerOpen = useUIStore(
    state => state.setWorkspaceExplorerOpen,
  );

  const overlayExplorer = !isWide;
  const showExplorer = isWide
    ? !workspaceExplorerCollapsed
    : workspaceExplorerOpen;

  return (
    <div className="workspace-shell">
      <ActivityBar t={t} />
      {showExplorer ? <WorkspaceFolderTree overlay={overlayExplorer} /> : null}
      {overlayExplorer && workspaceExplorerOpen ? (
        <button
          type="button"
          className="workspace-explorer-backdrop"
          aria-label={t('workspace.closeExplorer')}
          onClick={() => setWorkspaceExplorerOpen(false)}
        />
      ) : null}
      <div className="workspace-shell-main">
        <WorkspaceSessionTabBar t={t} />
        <AppMain>{children}</AppMain>
      </div>
    </div>
  );
};
