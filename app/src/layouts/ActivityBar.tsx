import {
  FolderCog,
  Keyboard,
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
import { useLocation, useNavigate } from 'react-router-dom';
import { useSourceStore } from '@/features/settings/sourceStore';
import { requestWorkspaceSync } from '@/features/workspace/syncFeedback';
import { formatSyncTargetLabel } from '@/features/workspace/syncTargetLabel';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useMobileViewport } from '@/hooks/useMobileViewport';
import { getMenuKeyByPath } from '@/router/config';
import { ROUTES } from '@/router/routes';
import { useActivityViews } from '@/plugins/useActivityViews';
import { useUIStore } from '@/stores/uiStore';
import { useResolvedActivityBar } from './useResolvedActivityBar';
import {
  firstVisibleActivityView,
  isBuiltinActivityBarId,
  MOBILE_ACTIVITY_BAR_MAX,
  type ActivityBarItemId,
} from './activityBarPrefs';
import './ActivityBar.css';

interface ActivityBarProps {
  t: (key: string, options?: Record<string, unknown>) => string;
}

type ActivityIcon =
  | typeof LayoutGrid
  | typeof RefreshCw
  | typeof Settings
  | typeof Keyboard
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
  const location = useLocation();
  const isMobile = useMobileViewport();
  const [moreOpen, setMoreOpen] = useState(false);
  const activeMenu = useUIStore(state => state.activeMenu);
  const setActiveMenu = useUIStore(state => state.setActiveMenu);
  const setCurrentView = useUIStore(state => state.setCurrentView);
  const currentView = useUIStore(state => state.currentView);
  const openSettingsModal = useUIStore(state => state.openSettingsModal);
  const openKeyboardHelp = useUIStore(state => state.openKeyboardHelp);
  const openWorkspaceModal = useUIStore(state => state.openWorkspaceModal);
  const { entries, pluginViewIds } = useResolvedActivityBar();
  const activityViews = useActivityViews();
  const bootedRef = useRef(false);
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
        kind: 'action',
      },
      keyboard: {
        id: 'keyboard',
        label: t('sidebar.keyboardShortcuts'),
        title: `${t('sidebar.keyboardShortcuts')} (F5)`,
        icon: Keyboard,
        onClick: () => {
          setMoreOpen(false);
          openKeyboardHelp();
        },
        kind: 'utility',
      },
      workspaces: {
        id: 'workspaces',
        label: t('workspace.manageExplorer'),
        icon: FolderCog,
        onClick: () => {
          setMoreOpen(false);
          openWorkspaceModal();
        },
        kind: 'utility',
      },
      settings: {
        id: 'settings',
        label: t('settings.title'),
        icon: Settings,
        onClick: () => {
          setMoreOpen(false);
          openSettingsModal();
        },
        kind: 'utility',
      },
    };
    return items;
  }, [
    navigateToLibrary,
    openKeyboardHelp,
    openSettingsModal,
    openWorkspaceModal,
    syncLabel,
    t,
  ]);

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
    if (
      currentView !== 'library' &&
      !activityViews.some(view => view.id === currentView)
    ) {
      setActiveMenu('library');
      setCurrentView('library');
    }
  }, [activityViews, currentView, setActiveMenu, setCurrentView]);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const firstViewId = firstVisibleActivityView(entries, pluginViewIds);
    if (firstViewId && firstViewId !== 'library') {
      setActiveMenu(firstViewId);
      setCurrentView(firstViewId);
      return;
    }
    if (firstViewId !== 'library') return;
    const current = getMenuKeyByPath(location.pathname);
    if (current === 'library') {
      setActiveMenu('library');
      setCurrentView('library');
      return;
    }
    if (!current) navigateToLibrary();
  }, [
    entries,
    navigateToLibrary,
    pluginViewIds,
    setActiveMenu,
    setCurrentView,
  ]);

  const renderBarItem = (item: ActivityItem, opts?: { expanded?: boolean }) => {
    const Icon = item.icon;
    const isSettings = item.id === 'settings';
    const isMore = item.kind === 'more';
    const isActive =
      item.kind === 'view'
        ? currentView === item.id
        : !isSettings &&
          !isMore &&
          item.id !== 'sync' &&
          activeMenu === item.id;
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
