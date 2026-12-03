import { useEscapeKey } from '@/ui';
import type { VersionInfo } from './version-info';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  History,
  Info,
  Palette,
  Puzzle,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useUIStore } from '@/stores/uiStore';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { getPlatform } from '@/platforms/platform';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { startPluginRuntime } from '@/plugins/runtime';
import { uiRegistry } from '@/plugins/uiRegistry';
import { SettingsCheckpointPanel } from './SettingsCheckpointPanel';
import { SettingsPluginsPanel } from './SettingsPluginsPanel';
import { SettingsPreferencesPanel } from './SettingsPreferencesPanel';
import { SettingsSyncPanel } from './SettingsSyncPanel';
import { SettingsUserConfigPanel } from './SettingsUserConfigPanel';
import { SettingsVersionPanel } from './SettingsVersionPanel';
import { SettingsWorkspacePanel } from './SettingsWorkspacePanel';
import type { SettingsSection } from './settingsTypes';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  t: (key: string) => string;
  versionInfo: VersionInfo;
}

const GENERAL_ITEMS: Array<{
  id: SettingsSection;
  labelKey: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'workspace',
    labelKey: 'settings.menuWorkspace',
    icon: <FolderOpen size={18} />,
  },
  {
    id: 'language',
    labelKey: 'settings.menuPreferences',
    icon: <Palette size={18} />,
  },
  {
    id: 'version',
    labelKey: 'settings.menuVersion',
    icon: <Info size={18} />,
  },
  {
    id: 'userConfig',
    labelKey: 'settings.menuUserConfig',
    icon: <Archive size={18} />,
  },
  {
    id: 'plugins',
    labelKey: 'settings.menuPlugins',
    icon: <Puzzle size={18} />,
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  t,
  versionInfo,
}) => {
  const settingsSection = useUIStore(state => state.settingsSection);
  const workspaceMode = useWorkspaceStore(state => state.mode);
  const workspaceLocalActive =
    isWorkspaceAvailable() && workspaceMode === 'local';
  const isMobile = useMobileViewport();
  const [activeSection, setActiveSection] =
    useState<SettingsSection>(settingsSection);
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    // 无本地工作区时不展示「工作区」设置（开库已由欢迎页负责）
    const nextSection =
      !workspaceLocalActive && settingsSection === 'workspace'
        ? 'language'
        : settingsSection;
    setActiveSection(nextSection);
    // 移动端打开设置先看菜单；桌面侧栏常显，不受此项影响
    setShowMobileMenu(isMobile);
  }, [isOpen, settingsSection, workspaceLocalActive, isMobile]);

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

  useEffect(() => {
    if (!isOpen || workspaceLocalActive) return;
    if (activeSection === 'workspace' || activeSection === 'checkpoint') {
      setActiveSection('language');
    }
  }, [isOpen, workspaceLocalActive, activeSection]);

  useEscapeKey(() => {
    if (isOpen) onClose();
  }, isOpen);

  if (!isOpen) return null;

  startPluginRuntime();
  const platform = getPlatform();
  const featureSections = uiRegistry
    .listSettingsSections()
    .filter(
      section =>
        !section.platforms ||
        section.platforms.length === 0 ||
        section.platforms.includes(platform),
    );

  const generalItems = workspaceLocalActive
    ? GENERAL_ITEMS
    : GENERAL_ITEMS.filter(item => item.id !== 'workspace');

  const groups: Array<{
    labelKey: string;
    items: Array<{
      id: SettingsSection;
      labelKey: string;
      icon: React.ReactNode;
    }>;
  }> = [
    { labelKey: 'settings.groupGeneral', items: generalItems },
    {
      labelKey: 'settings.groupSync',
      items: [
        {
          id: 'sync',
          labelKey: 'settings.menuSync',
          icon: <RefreshCw size={18} />,
        },
        ...(workspaceLocalActive
          ? [
              {
                id: 'checkpoint' as const,
                labelKey: 'settings.menuCheckpoint',
                icon: <History size={18} />,
              },
            ]
          : []),
      ],
    },
  ];

  if (featureSections.length > 0) {
    const byGroup = new Map<string, typeof featureSections>();
    for (const section of featureSections) {
      const key = section.groupKey ?? 'settings.groupExtensions';
      const list = byGroup.get(key) ?? [];
      list.push(section);
      byGroup.set(key, list);
    }
    for (const [labelKey, sections] of byGroup) {
      groups.push({
        labelKey,
        items: sections.map(section => ({
          id: section.id,
          labelKey: section.labelKey,
          icon: section.icon ?? <Puzzle size={18} />,
        })),
      });
    }
  }

  const navSection =
    activeSection === 'appearance' ? 'language' : activeSection;
  const activeItem = groups
    .flatMap(group => group.items)
    .find(item => item.id === navSection);
  const showingMobileDetail = isMobile && !showMobileMenu;
  const headerTitle =
    showingMobileDetail && activeItem
      ? t(activeItem.labelKey)
      : t('settings.title');

  const openSection = (id: SettingsSection) => {
    setActiveSection(id);
    if (isMobile) setShowMobileMenu(false);
  };

  const renderDesktopItem = (item: (typeof GENERAL_ITEMS)[number]) => (
    <button
      key={item.id}
      type="button"
      onClick={() => openSection(item.id)}
      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm transition-colors ${
        navSection === item.id
          ? 'border-r-2 border-[color:var(--pix-violet)] bg-white font-medium pix-text-brand'
          : 'text-gray-700 hover:bg-gray-100'
      }`}
    >
      {item.icon}
      {t(item.labelKey)}
    </button>
  );

  const sectionBody = (
    <>
      {activeSection === 'workspace' && <SettingsWorkspacePanel />}
      {(activeSection === 'language' || activeSection === 'appearance') && (
        <SettingsPreferencesPanel t={t} />
      )}
      {activeSection === 'version' && (
        <SettingsVersionPanel t={t} versionInfo={versionInfo} />
      )}
      {activeSection === 'userConfig' && <SettingsUserConfigPanel t={t} />}
      {activeSection === 'plugins' && <SettingsPluginsPanel t={t} />}
      {activeSection === 'sync' && <SettingsSyncPanel t={t} />}
      {activeSection === 'checkpoint' && <SettingsCheckpointPanel t={t} />}
      {featureSections.map(section => {
        if (activeSection !== section.id) return null;
        const Panel = section.component;
        return <Panel key={section.id} t={t} />;
      })}
    </>
  );

  return (
    <div
      className={
        isMobile
          ? 'fixed inset-0 z-[60] flex bg-white'
          : 'fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4'
      }
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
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
              <Settings
                size={20}
                className={`shrink-0 text-gray-700 ${isMobile ? 'ml-2' : ''}`}
              />
            )}
            <h2
              id="settings-modal-title"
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
            aria-label={t('settings.navLabel')}
          >
            {groups.map(group => (
              <section key={group.labelKey} className="mb-5">
                <p className="px-1 pb-2 text-xs font-medium text-gray-500">
                  {t(group.labelKey)}
                </p>
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                  {group.items.map((item, index) => (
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
            ))}
          </nav>
        ) : (
          <div className="flex min-h-0 flex-1">
            {isMobile ? null : (
              <nav
                className="w-48 shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50 py-3"
                aria-label={t('settings.navLabel')}
              >
                {groups.map(group => (
                  <div key={group.labelKey}>
                    <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-gray-400 first:pt-0">
                      {t(group.labelKey)}
                    </p>
                    <div>{group.items.map(renderDesktopItem)}</div>
                  </div>
                ))}
              </nav>
            )}

            <div
              className={`min-w-0 flex-1 overflow-y-auto ${isMobile ? 'px-4 py-4' : 'px-6 py-5'}`}
            >
              {sectionBody}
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
