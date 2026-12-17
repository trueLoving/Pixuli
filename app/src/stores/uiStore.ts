/**
 * 应用级别 UI 状态管理 Store
 * 管理全局 UI 状态，如模态框、侧边栏、全屏模式等
 */

import { getRepoConfigFromSource } from '@pixuli/core/sources';
import type { GitHubConfig } from '@pixuli/storage-github';
import type { ConnectionPurpose } from '@/features/source-type/connectionPurpose';
import type { SettingsSection } from '@/features/settings/settingsTypes';
import {
  EXPLORER_WIDTH_DEFAULT,
  EXPLORER_WIDTH_MAX,
  EXPLORER_WIDTH_MIN,
  INSPECTOR_WIDTH_DEFAULT,
  INSPECTOR_WIDTH_MAX,
  INSPECTOR_WIDTH_MIN,
  clampPanelWidth,
} from '../constants/panelWidth';
import { WIDE_BREAKPOINT_PX } from '@/hooks/useMobileViewport';
import { isStoragePluginRegistered } from '../storage/registry';
import { useAssetStore } from '@/features/library/assetStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { syncRepoConfigToAssetStore } from '@/features/settings/syncSourceRepoToAssetStore';
import { create } from 'zustand';

export type EditingSourceRepoConfig = Pick<
  GitHubConfig,
  'owner' | 'repo' | 'branch' | 'token' | 'path'
>;

const SETTINGS_VIEW_ID = 'settings';
const SYNC_VIEW_ID = 'sync';
const WORKSPACES_VIEW_ID = 'workspaces';
const LIBRARY_VIEW_ID = 'library';

function clearSettingsTransient() {
  return {
    settingsSyncAddOpen: false as const,
    settingsSyncPrefillPluginId: null,
    editingSourceId: null,
    editingSourcePluginId: null,
    editingSourceRepoConfig: null,
  };
}

function openSettingsViewState(section: SettingsSection) {
  return {
    showSettingsModal: true,
    showSyncDirectionModal: false,
    showWorkspaceModal: false,
    showKeyboardHelp: false,
    settingsSection: section,
    currentView: SETTINGS_VIEW_ID,
    activeMenu: SETTINGS_VIEW_ID,
  };
}

function openSyncViewState() {
  return {
    showSyncDirectionModal: true,
    showSettingsModal: false,
    showWorkspaceModal: false,
    showKeyboardHelp: false,
    currentView: SYNC_VIEW_ID,
    activeMenu: SYNC_VIEW_ID,
    ...clearSettingsTransient(),
  };
}

function openWorkspacesViewState() {
  return {
    showWorkspaceModal: true,
    showSettingsModal: false,
    showSyncDirectionModal: false,
    showKeyboardHelp: false,
    currentView: WORKSPACES_VIEW_ID,
    activeMenu: WORKSPACES_VIEW_ID,
    ...clearSettingsTransient(),
  };
}

interface UIState {
  // 模态框状态
  /**
   * 是否处于设置视图（与 currentView === 'settings' 同步；
   * 历史 API 名保留，便于侧栏/快捷键判断）。
   */
  showSettingsModal: boolean;
  /**
   * 是否处于同步 Activity（与 currentView === 'sync' 同步；
   * 历史 API 名保留）。
   */
  showSyncDirectionModal: boolean;
  /**
   * 是否处于工作区管理 Activity（与 currentView === 'workspaces' 同步；
   * 历史 API 名保留，原为弹层）。
   */
  showWorkspaceModal: boolean;
  /** 开库后壳层级快捷键帮助浮层（? / Shift+/） */
  showKeyboardHelp: boolean;
  /** 个人配置备份浮层 */
  showUserConfigBackup: boolean;
  /** 设置视图左侧默认选中的分区 */
  settingsSection: SettingsSection;
  /** 打开设置弹窗后自动展开内联「添加远端」选择器 */
  settingsSyncAddOpen: boolean;
  /** 空态等入口预选的服务（打开添加向导时带入） */
  settingsSyncPrefillPluginId: string | null;
  /** 新建连接时暂存向导用途 */
  pendingConnectionPurpose: ConnectionPurpose | null;

  // 编辑状态（REF-312：编辑弹窗表单数据以 sourceStore 快照为准）
  editingSourceId: string | null;
  editingSourcePluginId: string | null;
  editingSourceRepoConfig: EditingSourceRepoConfig | null;

  // 侧边栏状态
  sidebarCollapsed: boolean;
  /** 窄屏抽屉式侧边栏是否展开 */
  mobileSidebarOpen: boolean;
  activeMenu: string;

  // 全屏模式（应用级别，用于隐藏 Sidebar）
  isFullscreenMode: boolean;

  // 视图状态
  currentView: string;
  /** 工作区资源管理器当前选中的文件夹（空 = 根 `/`） */
  selectedFolderPath: string;
  /** 窄屏是否展开文件夹面板（overlay） */
  workspaceExplorerOpen: boolean;
  /** 宽屏是否折叠左侧文件夹大纲 */
  workspaceExplorerCollapsed: boolean;
  /** 宽屏资源浏览器宽度（px） */
  workspaceExplorerWidth: number;
  /** 宽屏 Inspector 宽度（px） */
  inspectorWidth: number;
  /** 宽屏/中屏 dock Inspector 是否折叠 */
  inspectorCollapsed: boolean;

  // Actions - 模态框
  setShowSettingsModal: (show: boolean) => void;

  // Actions - 编辑
  setEditingSourceId: (id: string | null) => void;

  // Actions - 侧边栏
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleMobileSidebar: () => void;
  closeMobileSidebar: () => void;
  setActiveMenu: (menu: string) => void;

  // Actions - 全屏模式
  setIsFullscreenMode: (isFullscreen: boolean) => void;

  // Actions - 视图
  setCurrentView: (view: string) => void;
  setSelectedFolderPath: (path: string) => void;
  setWorkspaceExplorerOpen: (open: boolean) => void;
  toggleWorkspaceExplorer: () => void;
  setWorkspaceExplorerCollapsed: (collapsed: boolean) => void;
  toggleWorkspaceExplorerCollapsed: () => void;
  /** Ctrl/Cmd+B：宽屏折叠大纲，窄屏开关 overlay */
  toggleWorkspaceFolderPanel: () => void;
  setWorkspaceExplorerWidth: (width: number) => void;
  setInspectorWidth: (width: number) => void;
  setInspectorCollapsed: (collapsed: boolean) => void;
  toggleInspectorCollapsed: () => void;

  // Actions - 模态框
  setShowWorkspaceModal: (show: boolean) => void;

  // Helper actions
  /** 编辑连接：打开设置 · 同步分区内的统一向导 */
  openConfigModalForEdit: (sourceId: string) => boolean;
  openConfigModal: () => void;
  /** 结束同步向导编辑态（清除 editingSource*） */
  closeConfigModal: () => void;
  openVersionInfo: () => void;
  openSettingsModal: (section?: SettingsSection) => void;
  closeSettingsModal: () => void;
  openSyncDirectionModal: () => void;
  closeSyncDirectionModal: () => void;
  openWorkspaceModal: () => void;
  closeWorkspaceModal: () => void;
  openKeyboardHelp: () => void;
  closeKeyboardHelp: () => void;
  toggleKeyboardHelp: () => void;
  openUserConfigBackup: () => void;
  closeUserConfigBackup: () => void;
  openSettingsModalForAddSource: (pluginId?: string) => void;
  clearSettingsSyncAddOpen: () => void;
  beginNewSource: (pluginId: string, purpose?: ConnectionPurpose) => void;
  /** 向导保存前写入 plugin 与用途，不打开分云大表单 */
  prepareNewSource: (pluginId: string, purpose?: ConnectionPurpose) => void;
}

export const useUIStore = create<UIState>(set => ({
  showSettingsModal: false,
  showSyncDirectionModal: false,
  settingsSection: 'language',
  settingsSyncAddOpen: false,
  settingsSyncPrefillPluginId: null,
  pendingConnectionPurpose: null,
  editingSourceId: null,
  editingSourcePluginId: null,
  editingSourceRepoConfig: null,
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  activeMenu: 'library',
  isFullscreenMode: false,
  currentView: 'library',
  selectedFolderPath: '',
  workspaceExplorerOpen: false,
  workspaceExplorerCollapsed: false,
  workspaceExplorerWidth: EXPLORER_WIDTH_DEFAULT,
  inspectorWidth: INSPECTOR_WIDTH_DEFAULT,
  inspectorCollapsed: false,
  showWorkspaceModal: false,
  showKeyboardHelp: false,
  showUserConfigBackup: false,

  setShowSettingsModal: (show: boolean) => {
    if (show) {
      useUIStore.getState().openSettingsModal();
      return;
    }
    useUIStore.getState().closeSettingsModal();
  },
  setShowWorkspaceModal: (show: boolean) => {
    if (show) {
      useUIStore.getState().openWorkspaceModal();
      return;
    }
    useUIStore.getState().closeWorkspaceModal();
  },

  setEditingSourceId: (id: string | null) => set({ editingSourceId: id }),

  setSidebarCollapsed: (collapsed: boolean) =>
    set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () =>
    set(state => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileSidebarOpen: (open: boolean) => set({ mobileSidebarOpen: open }),
  toggleMobileSidebar: () =>
    set(state => ({ mobileSidebarOpen: !state.mobileSidebarOpen })),
  closeMobileSidebar: () => set({ mobileSidebarOpen: false }),
  setActiveMenu: (menu: string) => set({ activeMenu: menu }),

  setIsFullscreenMode: (isFullscreen: boolean) =>
    set({ isFullscreenMode: isFullscreen }),

  setCurrentView: (view: string) =>
    set(state => {
      const leavingSettings =
        state.currentView === SETTINGS_VIEW_ID && view !== SETTINGS_VIEW_ID;
      return {
        currentView: view,
        showSettingsModal: view === SETTINGS_VIEW_ID,
        showSyncDirectionModal: view === SYNC_VIEW_ID,
        showWorkspaceModal: view === WORKSPACES_VIEW_ID,
        ...(leavingSettings ? clearSettingsTransient() : {}),
      };
    }),
  setSelectedFolderPath: (path: string) => set({ selectedFolderPath: path }),
  setWorkspaceExplorerOpen: (open: boolean) =>
    set({ workspaceExplorerOpen: open }),
  toggleWorkspaceExplorer: () =>
    set(state => ({ workspaceExplorerOpen: !state.workspaceExplorerOpen })),
  setWorkspaceExplorerCollapsed: (collapsed: boolean) =>
    set({ workspaceExplorerCollapsed: collapsed }),
  toggleWorkspaceExplorerCollapsed: () =>
    set(state => ({
      workspaceExplorerCollapsed: !state.workspaceExplorerCollapsed,
    })),
  toggleWorkspaceFolderPanel: () => {
    const wide =
      typeof window !== 'undefined' &&
      window.matchMedia(`(min-width: ${WIDE_BREAKPOINT_PX}px)`).matches;
    if (wide) {
      useUIStore.getState().toggleWorkspaceExplorerCollapsed();
      return;
    }
    useUIStore.getState().toggleWorkspaceExplorer();
  },
  setWorkspaceExplorerWidth: (width: number) =>
    set({
      workspaceExplorerWidth: clampPanelWidth(
        width,
        EXPLORER_WIDTH_MIN,
        EXPLORER_WIDTH_MAX,
      ),
    }),
  setInspectorWidth: (width: number) =>
    set({
      inspectorWidth: clampPanelWidth(
        width,
        INSPECTOR_WIDTH_MIN,
        INSPECTOR_WIDTH_MAX,
      ),
    }),
  setInspectorCollapsed: (collapsed: boolean) =>
    set({ inspectorCollapsed: collapsed }),
  toggleInspectorCollapsed: () =>
    set(state => ({ inspectorCollapsed: !state.inspectorCollapsed })),

  openConfigModalForEdit: (sourceId: string) => {
    const source = useSourceStore.getState().getSourceById(sourceId);
    if (!source || !isStoragePluginRegistered(source.pluginId)) {
      return false;
    }
    const repoConfig = getRepoConfigFromSource(source);
    if (repoConfig) {
      syncRepoConfigToAssetStore(source.pluginId, repoConfig);
    }
    set({
      ...openSettingsViewState('sync'),
      editingSourceId: sourceId,
      editingSourcePluginId: source.pluginId,
      editingSourceRepoConfig: repoConfig,
      settingsSyncAddOpen: false,
      settingsSyncPrefillPluginId: null,
    });
    return true;
  },

  openConfigModal: () => {
    useUIStore.getState().openSettingsModalForAddSource();
  },
  closeConfigModal: () =>
    set({
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
    }),
  openVersionInfo: () =>
    set({
      ...openSettingsViewState('version'),
      settingsSyncAddOpen: false,
      settingsSyncPrefillPluginId: null,
    }),
  openSettingsModal: (section = 'language') =>
    set({
      ...openSettingsViewState(section),
      settingsSyncAddOpen: false,
      settingsSyncPrefillPluginId: null,
    }),
  closeSettingsModal: () =>
    set({
      showSettingsModal: false,
      showSyncDirectionModal: false,
      showWorkspaceModal: false,
      currentView: LIBRARY_VIEW_ID,
      activeMenu: LIBRARY_VIEW_ID,
      ...clearSettingsTransient(),
    }),
  openSyncDirectionModal: () => set(openSyncViewState()),
  closeSyncDirectionModal: () =>
    set(state => {
      if (state.currentView !== SYNC_VIEW_ID) {
        return { showSyncDirectionModal: false };
      }
      return {
        showSyncDirectionModal: false,
        currentView: LIBRARY_VIEW_ID,
        activeMenu: LIBRARY_VIEW_ID,
      };
    }),
  openWorkspaceModal: () => set(openWorkspacesViewState()),
  closeWorkspaceModal: () =>
    set(state => {
      if (state.currentView !== WORKSPACES_VIEW_ID) {
        return { showWorkspaceModal: false };
      }
      return {
        showWorkspaceModal: false,
        currentView: LIBRARY_VIEW_ID,
        activeMenu: LIBRARY_VIEW_ID,
      };
    }),
  openKeyboardHelp: () => set({ showKeyboardHelp: true }),
  closeKeyboardHelp: () => set({ showKeyboardHelp: false }),
  toggleKeyboardHelp: () =>
    set(state => ({ showKeyboardHelp: !state.showKeyboardHelp })),
  openUserConfigBackup: () => set({ showUserConfigBackup: true }),
  closeUserConfigBackup: () => set({ showUserConfigBackup: false }),
  openSettingsModalForAddSource: (pluginId?: string) =>
    set({
      ...openSettingsViewState('sync'),
      settingsSyncAddOpen: true,
      settingsSyncPrefillPluginId: pluginId ?? null,
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
    }),
  clearSettingsSyncAddOpen: () =>
    set({
      settingsSyncAddOpen: false,
      settingsSyncPrefillPluginId: null,
    }),
  prepareNewSource: (pluginId: string, purpose?: ConnectionPurpose) => {
    useAssetStore.setState({
      storageType: pluginId,
    });
    set({
      editingSourceId: null,
      editingSourcePluginId: null,
      editingSourceRepoConfig: null,
      pendingConnectionPurpose: purpose ?? 'defaultSync',
    });
  },
  beginNewSource: (pluginId: string, purpose?: ConnectionPurpose) => {
    useUIStore.getState().openSettingsModalForAddSource(pluginId);
    if (purpose) {
      set({ pendingConnectionPurpose: purpose });
    }
  },
}));
