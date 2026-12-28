import {
  FolderCog,
  LayoutGrid,
  MoreHorizontal,
  Puzzle,
  RefreshCw,
  Settings,
} from 'lucide-react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useSourceStore } from '@/features/settings/sourceStore';
import { requestWorkspaceSync } from '@/features/workspace/syncFeedback';
import { formatSyncTargetLabel } from '@/features/workspace/syncTargetLabel';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import { ROUTES } from '@/router/routes';
import { useActivityViews } from '@/plugins/useActivityViews';
import { externalPluginsRegistered } from '@/plugins/runtime';
import {
  subscribeWorkspacePlugins,
  whenWorkspacePluginsIdle,
} from '@/plugins/workspacePlugins';
import { hasOpenModalDialog } from '@/features/library/libraryShortcutGate';
import { useUIStore } from '@/stores/uiStore';
import { useActivityBarStore } from './activityBarStore';
import { useResolvedActivityBar } from './useResolvedActivityBar';
import {
  firstVisibleActivityView,
  isBuiltinActivityBarId,
  MOBILE_ACTIVITY_BAR_MAX,
  resolveActiveActivityView,
  resolveStartupActivityTarget,
  type ActivityBarItemId,
} from './activityBarPrefs';
import {
  activityViewIndexFromFunctionKey,
  pickActivityItemAtIndex,
} from './activityBarHotkeys';
import './ActivityBar.css';

function isEditableHotkeyTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (!target.isConnected) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

interface ActivityBarProps {
  t: (key: string, options?: Record<string, unknown>) => string;
}

type ActivityIcon =
  | typeof LayoutGrid
  | typeof RefreshCw
  | typeof Settings
  | typeof FolderCog
  | typeof MoreHorizontal;

type ActivityItem = {
  id: string;
  label: string;
  title?: string;
  icon: ActivityIcon;
  iconNode?: React.ReactNode;
  onClick: () => void;
  kind: 'view' | 'action' | 'utility' | 'more';
};

export const ActivityBar: React.FC<ActivityBarProps> = ({ t }) => {
  const navigate = useNavigate();
  const isMobile = useMobileViewport();
  const [moreOpen, setMoreOpen] = useState(false);
  const activeMenu = useUIStore(state => state.activeMenu);
  const setActiveMenu = useUIStore(state => state.setActiveMenu);
  const setCurrentView = useUIStore(state => state.setCurrentView);
  const currentView = useUIStore(state => state.currentView);
  const { entries, pluginViewIds } = useResolvedActivityBar();
  const storedEntries = useActivityBarStore(state => state.entries);
  const activityViews = useActivityViews();
  /** 已按「第一个可见 view」完成过启动落点；无可见 view 时保持 false 以等待插件注册 */
  const bootedRef = useRef(false);
  /**
   * 第三方插件按工作区加载完成后，再允许跳过「仍未出现」的保存插件位，
   * 避免启动瞬间把 notes 等尚未 onload 的首位误激活成第二项。
   */
  const [pluginViewsReady, setPluginViewsReady] = useState(false);
  const sources = useSourceStore(state => state.sources);
  const selectedSourceId = useSourceStore(state => state.selectedSourceId);
  const pushing = useWorkspaceStore(state => state.pushing);
  const syncing = useWorkspaceStore(state => state.syncing);
  const workspaceLoading = useWorkspaceStore(state => state.loading);
  const pendingPush = useWorkspaceStore(
    state => state.syncStatus?.pendingPush ?? 0,
  );
  const syncBusy = pushing || syncing || workspaceLoading;
  const syncTargetLabel = useMemo(() => {
    const source = selectedSourceId
      ? sources.find(item => item.id === selectedSourceId)
      : sources[0];
    return formatSyncTargetLabel(source, '');
  }, [selectedSourceId, sources]);
  const syncLabel = syncTargetLabel
    ? t('workspace.syncTo', { target: syncTargetLabel })
    : t('sidebar.sync');

  const closeMore = useCallback(() => setMoreOpen(false), []);

  useEffect(() => {
    if (!moreOpen) return;
    const onClose = () => setMoreOpen(false);
    window.addEventListener('pixuli:closeActivityMore', onClose);
    return () =>
      window.removeEventListener('pixuli:closeActivityMore', onClose);
  }, [moreOpen]);

  const navigateToLibrary = useCallback(() => {
    setMoreOpen(false);
    setActiveMenu('library');
    setCurrentView('library');
    navigate(ROUTES.LIBRARY);
  }, [navigate, setActiveMenu, setCurrentView]);

  const openPluginView = useCallback(
    (id: string) => {
      setMoreOpen(false);
      setActiveMenu(id);
      setCurrentView(id);
    },
    [setActiveMenu, setCurrentView],
  );

  const itemsById = useMemo(() => {
    const items: Record<ActivityBarItemId, ActivityItem> = {
      library: {
        id: 'library',
        label: t('sidebar.library'),
        icon: LayoutGrid,
        onClick: navigateToLibrary,
        kind: 'view',
      },
      sync: {
        id: 'sync',
        label: t('sidebar.sync'),
        title: syncLabel,
        icon: RefreshCw,
        onClick: () => {
          setMoreOpen(false);
          requestWorkspaceSync();
        },
        kind: 'view',
      },
      workspaces: {
        id: 'workspaces',
        label: t('workspace.manageExplorer'),
        icon: FolderCog,
        onClick: () => {
          setMoreOpen(false);
          setActiveMenu('workspaces');
          setCurrentView('workspaces');
        },
        kind: 'view',
      },
      settings: {
        id: 'settings',
        label: t('settings.title'),
        icon: Settings,
        onClick: () => {
          setMoreOpen(false);
          setActiveMenu('settings');
          setCurrentView('settings');
        },
        kind: 'view',
      },
    };
    return items;
  }, [navigateToLibrary, setActiveMenu, setCurrentView, syncLabel, t]);

  const visibleItems = useMemo(() => {
    const viewsById = new Map(activityViews.map(view => [view.id, view]));
    return entries
      .filter(entry => entry.visible)
      .map(entry => {
        if (isBuiltinActivityBarId(entry.id)) return itemsById[entry.id];
        const view = viewsById.get(entry.id);
        if (!view) return undefined;
        const item: ActivityItem = {
          id: view.id,
          label: t(view.labelKey),
          icon: Puzzle,
          iconNode: view.icon,
          onClick: () => openPluginView(view.id),
          kind: 'view',
        };
        return item;
      })
      .filter((item): item is ActivityItem => Boolean(item));
  }, [activityViews, entries, itemsById, openPluginView, t]);

  useEffect(() => {
    if (!isMobile || visibleItems.length <= MOBILE_ACTIVITY_BAR_MAX) {
      setMoreOpen(false);
    }
  }, [isMobile, visibleItems.length]);

  useEffect(() => {
    let cancelled = false;
    const markReady = async () => {
      await externalPluginsRegistered;
      await whenWorkspacePluginsIdle();
      // reconcile 里 onload 已注册 UI，再等两帧让 useSyncExternalStore / retain 刷完
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      if (!cancelled) setPluginViewsReady(true);
    };
    setPluginViewsReady(false);
    void markReady();
    const unsub = subscribeWorkspacePlugins(() => {
      setPluginViewsReady(false);
      void markReady();
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    const activateView = (id: string) => {
      setActiveMenu(id);
      setCurrentView(id);
      if (id === 'library') {
        navigate(ROUTES.LIBRARY);
      }
    };

    if (!bootedRef.current) {
      const preferred = resolveStartupActivityTarget(
        storedEntries,
        pluginViewIds,
      );
      if (preferred?.kind === 'pending') {
        // 首位是尚未加载的插件视图：等加载；就绪后仍没有则回退到当前可见项
        if (!pluginViewsReady) return;
      } else if (preferred?.kind === 'view') {
        bootedRef.current = true;
        activateView(preferred.id);
        return;
      }

      const firstViewId = firstVisibleActivityView(entries, pluginViewIds);
      // 藏掉资源库且插件尚未挂上时，先等可见 view 出现
      if (!firstViewId) {
        if (!pluginViewsReady) return;
        return;
      }
      bootedRef.current = true;
      activateView(firstViewId);
      return;
    }

    const nextViewId = resolveActiveActivityView({
      currentView,
      entries,
      pluginViewIds,
    });
    if (nextViewId && nextViewId !== currentView) {
      activateView(nextViewId);
    }
  }, [
    currentView,
    entries,
    navigate,
    pluginViewIds,
    pluginViewsReady,
    setActiveMenu,
    setCurrentView,
    storedEntries,
  ]);

  /** F1–F12：按可见活动栏顺序激活对应项（不含「更多」） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableHotkeyTarget(event.target)) return;
      const ui = useUIStore.getState();
      if (ui.showKeyboardHelp || hasOpenModalDialog()) return;
      const index = activityViewIndexFromFunctionKey(event.key);
      if (index === null) return;
      const item = pickActivityItemAtIndex(visibleItems, index);
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      setMoreOpen(false);
      item.onClick();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visibleItems]);

  const renderBarItem = (item: ActivityItem, opts?: { expanded?: boolean }) => {
    const Icon = item.icon;
    const isSettings = item.id === 'settings';
    const isMore = item.kind === 'more';
    const isActive =
      item.kind === 'view'
        ? currentView === item.id
        : !isMore && activeMenu === item.id;
    const isBusy = item.id === 'sync' && syncBusy;
    const showMoreBadge = isMore && !moreOpen && (syncBusy || pendingPush > 0);
    const caption = item.title ?? item.label;
    return (
      <button
        key={item.id}
        type="button"
        className={[
          'activity-bar-item',
          isActive ? 'activity-bar-item--active' : '',
          isBusy ? 'activity-bar-item--busy' : '',
          isSettings ? 'activity-bar-item--settings' : '',
          isMore && opts?.expanded ? 'activity-bar-item--more-open' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        title={isBusy ? t('workspace.syncing') : caption}
        aria-label={isBusy ? t('workspace.syncing') : caption}
        aria-pressed={isActive || undefined}
        aria-expanded={isMore ? Boolean(opts?.expanded) : undefined}
        aria-haspopup={isMore ? 'dialog' : undefined}
        aria-busy={isBusy || undefined}
        onClick={item.onClick}
      >
        {item.iconNode ? (
          <span
            className={`activity-bar-icon ${isBusy ? 'activity-bar-spin' : ''}`.trim()}
            aria-hidden
          >
            {item.iconNode}
          </span>
        ) : (
          <Icon
            size={22}
            className={`activity-bar-icon ${isBusy ? 'activity-bar-spin' : ''}`.trim()}
            aria-hidden
          />
        )}
        {isBusy ? (
          <span className="activity-bar-badge">
            {t('workspace.syncingShort')}
          </span>
        ) : item.id === 'sync' && pendingPush > 0 ? (
          <span
            className="activity-bar-badge activity-bar-badge--pending"
            aria-label={t('workspace.pendingPush', { count: pendingPush })}
          >
            {pendingPush > 99 ? '99+' : String(pendingPush)}
          </span>
        ) : showMoreBadge ? (
          <span
            className={[
              'activity-bar-badge',
              syncBusy ? '' : 'activity-bar-badge--pending',
            ]
              .filter(Boolean)
              .join(' ')}
            aria-label={
              syncBusy
                ? t('workspace.syncing')
                : t('workspace.pendingPush', { count: pendingPush })
            }
          >
            {syncBusy
              ? t('workspace.syncingShort')
              : pendingPush > 99
                ? '99+'
                : String(pendingPush)}
          </span>
        ) : null}
        {isMobile ? (
          <span className="activity-bar-item-label">{item.label}</span>
        ) : null}
      </button>
    );
  };

  if (isMobile) {
    const overflow = visibleItems.length > MOBILE_ACTIVITY_BAR_MAX;
    const moreItem: ActivityItem = {
      id: 'more',
      label: t('workspace.activityMore'),
      icon: MoreHorizontal,
      onClick: () => setMoreOpen(open => !open),
      kind: 'more',
    };
    const barItems = overflow
      ? [...visibleItems.slice(0, MOBILE_ACTIVITY_BAR_MAX - 1), moreItem]
      : visibleItems;
    const sheetItems = overflow
      ? visibleItems.slice(MOBILE_ACTIVITY_BAR_MAX - 1)
      : [];
    return (
      <>
        {moreOpen && sheetItems.length > 0 ? (
          <button
            type="button"
            className="activity-more-backdrop"
            aria-label={t('image.actions.dismissMenu')}
            onClick={closeMore}
          />
        ) : null}
        <nav
          className={[
            'activity-bar activity-bar--mobile',
            moreOpen ? 'activity-bar--more-open' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-label={t('workspace.activityBar')}
        >
          {moreOpen && sheetItems.length > 0 ? (
            <div
              className="activity-bar-more"
              style={
                {
                  '--activity-bar-cols': barItems.length,
                } as React.CSSProperties
              }
              role="group"
              aria-label={t('workspace.activityMoreSheet')}
            >
              {sheetItems.map(item => renderBarItem(item))}
            </div>
          ) : null}
          <div
            className="activity-bar-row"
            style={
              {
                '--activity-bar-cols': barItems.length,
              } as React.CSSProperties
            }
          >
            {barItems.map(item =>
              renderBarItem(item, {
                expanded: item.kind === 'more' ? moreOpen : undefined,
              }),
            )}
          </div>
        </nav>
      </>
    );
  }

  return (
    <nav className="activity-bar" aria-label={t('workspace.activityBar')}>
      <div className="activity-bar-main">
        {visibleItems.map(item => renderBarItem(item))}
      </div>
    </nav>
  );
};
