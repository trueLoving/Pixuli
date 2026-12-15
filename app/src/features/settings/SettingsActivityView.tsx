import { useEscapeKey } from '@/ui';
import type { VersionInfo } from './version-info';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import {
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  Keyboard,
  Palette,
  Puzzle,
  RefreshCw,
  Settings,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useUIStore } from '@/stores/uiStore';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { getPlatform } from '@/platforms/platform';
import { isWorkspaceAvailable } from '@/platforms/workspacePlatform';
import { startPluginRuntime } from '@/plugins/runtime';
import { uiRegistry } from '@/plugins/uiRegistry';
import { SettingsCheckpointPanel } from './SettingsCheckpointPanel';
import { SettingsKeyboardPanel } from './SettingsKeyboardPanel';
import { SettingsPluginsPanel } from './SettingsPluginsPanel';
import { SettingsPreferencesPanel } from './SettingsPreferencesPanel';
import { SettingsSyncPanel } from './SettingsSyncPanel';
import { SettingsVersionPanel } from './SettingsVersionPanel';
import type { SettingsSection } from './settingsTypes';
import './SettingsActivityView.css';

declare const __VERSION_INFO__: VersionInfo;

/**
 * D2.15 分层 settings.json 落地前：不展示「个人配置备份」菜单与面板
 *（导出/导入结构不稳定）。SettingsUserConfigPanel / transfer 代码保留，稳定后加回 GENERAL_ITEMS。
 */
const GENERAL_ITEMS: Array<{
  id: SettingsSection;
  labelKey: string;
  icon: React.ReactNode;
}> = [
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
    id: 'plugins',
    labelKey: 'settings.menuPlugins',
    icon: <Puzzle size={18} />,
  },
  {
    id: 'keyboard',
    labelKey: 'settings.menuKeyboard',
    icon: <Keyboard size={18} />,
  },
];

/** Activity Bar 主界面：设置（内置视图，非弹层） */
export function SettingsActivityView({ t }: { t: (key: string) => string }) {
  const settingsSection = useUIStore(state => state.settingsSection);
  const closeSettingsModal = useUIStore(state => state.closeSettingsModal);
  const workspaceMode = useWorkspaceStore(state => state.mode);
  const workspaceLocalActive =
    isWorkspaceAvailable() && workspaceMode === 'local';
  const isMobile = useMobileViewport();
  const [activeSection, setActiveSection] =
    useState<SettingsSection>(settingsSection);
  const [showMobileMenu, setShowMobileMenu] = useState(true);
  const versionInfo = __VERSION_INFO__;

  useEffect(() => {
    const nextSection =
      settingsSection === 'workspace' ||
      settingsSection === 'userConfig' ||
      (settingsSection === 'checkpoint' && !workspaceLocalActive)
        ? 'language'
        : settingsSection;
    setActiveSection(nextSection);
    setShowMobileMenu(isMobile);
  }, [settingsSection, workspaceLocalActive, isMobile]);

  useEffect(() => {
    if (workspaceLocalActive) return;
    if (activeSection === 'checkpoint') {
      setActiveSection('language');
    }
  }, [workspaceLocalActive, activeSection]);

  useEscapeKey(() => {
    closeSettingsModal();
  }, true);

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

  const groups: Array<{
    labelKey: string;
    items: Array<{
      id: SettingsSection;
      labelKey: string;
      icon: React.ReactNode;
    }>;
  }> = [
    { labelKey: 'settings.groupGeneral', items: GENERAL_ITEMS },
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
      {(activeSection === 'language' || activeSection === 'appearance') && (
        <SettingsPreferencesPanel t={t} />
      )}
      {activeSection === 'version' && (
        <SettingsVersionPanel t={t} versionInfo={versionInfo} />
      )}
      {activeSection === 'plugins' && <SettingsPluginsPanel t={t} />}
      {activeSection === 'keyboard' && <SettingsKeyboardPanel t={t} />}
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
      className="settings-activity"
      role="region"
      aria-labelledby="settings-activity-title"
    >
      <div className="settings-activity-header">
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
            id="settings-activity-title"
            className="truncate text-lg font-semibold text-gray-900"
          >
            {headerTitle}
          </h2>
        </div>
      </div>

      {isMobile && showMobileMenu ? (
        <nav
          className="settings-activity-nav-mobile"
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
        <div className="settings-activity-body">
          {isMobile ? null : (
            <nav
              className="settings-activity-nav"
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
            className={`settings-activity-panel ${isMobile ? 'px-4 py-4' : 'px-6 py-5'}`}
          >
            {sectionBody}
          </div>
        </div>
      )}
    </div>
  );
}
