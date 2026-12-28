import {
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Folders,
  FolderTree,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useEscapeKey } from '@/ui';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { WorkspaceManagePanel } from '@/features/workspace/WorkspaceManagePanel';
import { WorkspacePixuliPanel } from '@/features/workspace/WorkspacePixuliPanel';
import type { WorkspaceManageSection } from '@/features/workspace/workspaceManageTypes';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { useUIStore } from '@/stores/uiStore';
import './WorkspaceActivityView.css';

const NAV_ITEMS: Array<{
  id: WorkspaceManageSection;
  labelKey: string;
  icon: React.ReactNode;
  requiresActive?: boolean;
}> = [
  {
    id: 'current',
    labelKey: 'workspace.currentSectionTitle',
    icon: <FolderKanban size={18} />,
    requiresActive: true,
  },
  {
    id: 'local',
    labelKey: 'workspace.localWorkspacesTitle',
    icon: <Folders size={18} />,
  },
  {
    id: 'pixuli',
    labelKey: 'workspace.pixuliSectionTitle',
    icon: <FolderTree size={18} />,
    requiresActive: true,
  },
];

/** Activity Bar 主界面：工作区管理（内置视图，非弹层） */
export function WorkspaceActivityView({ t }: { t: (key: string) => string }) {
  const closeWorkspaceModal = useUIStore(state => state.closeWorkspaceModal);
  const isMobile = useMobileViewport();
  const workspaceMode = useWorkspaceStore(state => state.mode);
  const localActive = isWorkspaceAvailable() && workspaceMode === 'local';
  const [activeSection, setActiveSection] =
    useState<WorkspaceManageSection>('current');
  const [showMobileMenu, setShowMobileMenu] = useState(true);

  useEscapeKey(() => {
    closeWorkspaceModal();
  }, true);

  useEffect(() => {
    setActiveSection(localActive ? 'current' : 'local');
    setShowMobileMenu(isMobile);
  }, [localActive, isMobile]);

  useEffect(() => {
    if (localActive) return;
    if (activeSection === 'current' || activeSection === 'pixuli') {
      setActiveSection('local');
    }
  }, [localActive, activeSection]);

  const navItems = NAV_ITEMS.filter(
    item => !item.requiresActive || localActive,
  );
  const activeItem = navItems.find(item => item.id === activeSection);
  const showingMobileDetail = isMobile && !showMobileMenu;
  const headerTitle =
    showingMobileDetail && activeItem
      ? t(activeItem.labelKey)
      : t('workspace.manageTitle');

  const openSection = (id: WorkspaceManageSection) => {
    setActiveSection(id);
    if (isMobile) setShowMobileMenu(false);
  };

  const renderDesktopItem = (item: (typeof NAV_ITEMS)[number]) => (
    <button
      key={item.id}
      type="button"
      onClick={() => openSection(item.id)}
      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors ${
        activeSection === item.id
          ? 'border-r-2 border-[color:var(--pix-violet)] bg-[var(--pix-bg-elevated)] font-medium pix-text-brand'
          : 'text-gray-700 hover:bg-gray-100'
      }`}
    >
      {item.icon}
      {t(item.labelKey)}
    </button>
  );

  return (
    <div
      className="workspace-activity"
      role="region"
      aria-labelledby="workspace-activity-title"
    >
      <div className="workspace-activity-header">
        <div className="flex min-w-0 items-center gap-1">
          {showingMobileDetail ? (
            <button
              type="button"
              onClick={() => setShowMobileMenu(true)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100"
              aria-label={t('settings.back')}
            >
              <ChevronLeft size={22} />
            </button>
          ) : (
            <FolderKanban
              size={20}
              className={`shrink-0 text-gray-700 ${isMobile ? 'ml-2' : ''}`}
            />
          )}
          <h2
            id="workspace-activity-title"
            className="truncate text-lg font-semibold text-gray-900"
          >
            {headerTitle}
          </h2>
        </div>
      </div>

      {isMobile && showMobileMenu ? (
        <nav
          className="workspace-activity-nav-mobile"
          aria-label={t('workspace.navLabel')}
        >
          <section className="mb-5">
            <p className="px-1 pb-2 text-xs font-medium text-gray-500">
              {t('workspace.manageTitle')}
            </p>
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-[var(--pix-bg-elevated)]">
              {navItems.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openSection(item.id)}
                  className={`flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-sm text-gray-900 ${
                    index > 0 ? 'border-t border-gray-100' : ''
                  }`}
                >
                  <span className="text-gray-600">{item.icon}</span>
                  <span className="min-w-0 flex-1 font-medium">
                    {t(item.labelKey)}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-gray-400" />
                </button>
              ))}
            </div>
          </section>
        </nav>
      ) : (
        <div className="workspace-activity-body">
          {isMobile ? null : (
            <nav
              className="workspace-activity-nav"
              aria-label={t('workspace.navLabel')}
            >
              <p className="px-4 pb-1 pt-0 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                {t('workspace.manageTitle')}
              </p>
              <div>{navItems.map(renderDesktopItem)}</div>
            </nav>
          )}

          <div
            className={`workspace-activity-panel ${isMobile ? 'px-4 py-4' : 'px-6 py-5'}`}
          >
            {activeSection === 'pixuli' ? (
              <WorkspacePixuliPanel />
            ) : (
              <WorkspaceManagePanel section={activeSection} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
