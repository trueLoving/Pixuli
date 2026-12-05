import { Plus, X } from 'lucide-react';
import React from 'react';
import { useWorkspaceViewStore } from '@/features/workspace/workspaceViewStore';
import { isDesktop } from '@/platforms/platform';
import { useWideViewport } from '@/hooks/useMobileViewport';
import './WorkspaceSessionTabBar.css';

interface WorkspaceSessionTabBarProps {
  t: (key: string) => string;
}

/** 当前工作区内的多视图页签（不换库） */
export const WorkspaceSessionTabBar: React.FC<WorkspaceSessionTabBarProps> = ({
  t,
}) => {
  const isWide = useWideViewport();
  const showBar = isDesktop() || isWide;
  const workspaceId = useWorkspaceViewStore(state => state.workspaceId);
  const views = useWorkspaceViewStore(state => state.views);
  const activeViewId = useWorkspaceViewStore(state => state.activeViewId);
  const switchTo = useWorkspaceViewStore(state => state.switchTo);
  const closeView = useWorkspaceViewStore(state => state.closeView);
  const openNew = useWorkspaceViewStore(state => state.openNew);

  if (!showBar || !workspaceId || views.length === 0) {
    return null;
  }

  return (
    <div
      className="workspace-session-tabbar"
      role="tablist"
      aria-label={t('workspace.viewTabs')}
    >
      <div className="workspace-session-tabbar-scroll">
        {views.map(view => {
          const selected = view.id === activeViewId;
          return (
            <div
              key={view.id}
              className={`workspace-session-tab${selected ? ' is-active' : ''}`}
              role="presentation"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selected}
                className="workspace-session-tab-main"
                title={view.selectedFolderPath || '/'}
                onClick={() => {
                  if (!selected) switchTo(view.id);
                }}
              >
                <span className="workspace-session-tab-title">
                  {view.title || t('workspace.viewRoot')}
                </span>
              </button>
              {views.length > 1 ? (
                <button
                  type="button"
                  className="workspace-session-tab-close"
                  aria-label={t('workspace.closeView').replace(
                    '{{name}}',
                    view.title || t('workspace.viewRoot'),
                  )}
                  onClick={event => {
                    event.stopPropagation();
                    closeView(view.id);
                  }}
                >
                  <X size={14} aria-hidden />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="workspace-session-tab-new"
        title={t('workspace.newView')}
        aria-label={t('workspace.newView')}
        onClick={() => {
          openNew();
        }}
      >
        <Plus size={16} aria-hidden />
      </button>
    </div>
  );
};
