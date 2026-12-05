import {
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Folders,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useEscapeKey } from '@/ui';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { WorkspaceManagePanel } from '@/features/workspace/WorkspaceManagePanel';
import type { WorkspaceManageSection } from '@/features/workspace/workspaceManageTypes';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';

interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  t: (key: string) => string;
}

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
];

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  isOpen,
  onClose,
  t,
}) => {
  const isMobile = useMobileViewport();
  const workspaceMode = useWorkspaceStore(state => state.mode);
  const localActive = isWorkspaceAvailable() && workspaceMode === 'local';
  const [activeSection, setActiveSection] =
    useState<WorkspaceManageSection>('current');
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);

  useEscapeKey(() => {
    if (isOpen) onClose();
  }, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setActiveSection(localActive ? 'current' : 'local');
    setShowMobileMenu(isMobile);
  }, [isOpen, localActive, isMobile]);

  useEffect(() => {
    if (!isOpen || localActive) return;
    if (activeSection === 'current') {
      setActiveSection('local');
    }
  }, [isOpen, localActive, activeSection]);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = panel.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      (focusable ?? panel).focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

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
          ? 'border-r-2 border-[color:var(--pix-violet)] bg-white font-medium pix-text-brand'
          : 'text-gray-700 hover:bg-gray-100'
      }`}
    >
      {item.icon}
      {t(item.labelKey)}
    </button>
  );

  return (
    <div
      className={
        isMobile
          ? 'fixed inset-0 z-[70] flex bg-white'
          : 'fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4'
      }
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-modal-title"
      onClick={isMobile ? undefined : onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={
          isMobile
            ? 'flex h-full min-h-0 w-full flex-col bg-white pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none'
            : 'flex h-[min(90dvh,720px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-xl outline-none'
        }
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-3 py-3 md:px-5 md:py-4">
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
              id="workspace-modal-title"
              className="truncate text-lg font-semibold text-gray-900"
            >
              {headerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label={t('settings.close')}
          >
            <X size={20} />
          </button>
        </div>

        {isMobile && showMobileMenu ? (
          <nav
            className="min-h-0 flex-1 overflow-y-auto bg-gray-50 px-4 py-4"
            aria-label={t('workspace.navLabel')}
          >
            <section className="mb-5">
              <p className="px-1 pb-2 text-xs font-medium text-gray-500">
                {t('workspace.manageTitle')}
              </p>
              <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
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
                    <ChevronRight
                      size={16}
                      className="shrink-0 text-gray-400"
                    />
                  </button>
                ))}
              </div>
            </section>
          </nav>
        ) : (
          <div className="flex min-h-0 flex-1">
            {isMobile ? null : (
              <nav
                className="w-48 shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50 py-3"
                aria-label={t('workspace.navLabel')}
              >
                <p className="px-4 pb-1 pt-0 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  {t('workspace.manageTitle')}
                </p>
                <div>{navItems.map(renderDesktopItem)}</div>
              </nav>
            )}

            <div
              className={`min-w-0 flex-1 overflow-y-auto ${isMobile ? 'px-4 py-4' : 'px-6 py-5'}`}
            >
              <WorkspaceManagePanel section={activeSection} />
            </div>
          </div>
        )}

        {isMobile ? null : (
          <div className="flex justify-end border-t border-gray-200 px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md pix-btn-primary px-4 py-2 text-sm"
            >
              {t('settings.close')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
