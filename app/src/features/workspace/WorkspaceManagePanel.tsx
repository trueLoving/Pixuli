import {
  FolderOpen,
  FolderPlus,
  FolderSync,
  ScanSearch,
  Trash2,
} from 'lucide-react';
import React from 'react';
import { useI18n } from '@/i18n/useI18n';
import {
  isFileSystemAccessSupported,
  isMobileWorkspaceActive,
  isOpfsSupported,
  isWebWorkspaceActive,
  isWorkspaceAvailable,
} from '@/platforms/workspacePlatform';
import { useAssetStore } from '@/features/library/assetStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { useUIStore } from '@/stores/uiStore';
import { WorkspaceReconnectCard } from '@/features/workspace/WorkspaceReconnectCard';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useWorkspaceSessionStore } from '@/features/workspace/workspaceSessionStore';
import { formatWorkspaceTitle } from '@/features/workspace/workspacePathDisplay';
import type { WorkspaceManageSection } from '@/features/workspace/workspaceManageTypes';
import { formatSyncOutcome } from './syncOutcome';

function formatSyncTime(
  iso: string | null | undefined,
  t: (key: string) => string,
) {
  if (!iso) {
    return t('workspace.syncNever');
  }
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

interface WorkspaceManagePanelProps {
  section: WorkspaceManageSection;
}

export const WorkspaceManagePanel: React.FC<WorkspaceManagePanelProps> = ({
  section,
}) => {
  const { t } = useI18n();
  const {
    displayName,
    rootPath,
    rootDisplayPath,
    pushing,
    syncing,
    syncStatus,
    syncMessage,
    syncOutcome,
    error,
    loading,
    scanWorkspace,
    pickWorkspace,
    clearWorkspace,
    clearError,
    isLocalActive,
    reconnect,
  } = useWorkspaceStore();
  const loadAssets = useAssetStore(state => state.loadAssets);
  const sources = useSourceStore(state => state.sources);
  const hasRemote = sources.length > 0;
  const busy = pushing || syncing || loading;
  const localActive = isLocalActive();
  const isWebWorkspace = isWebWorkspaceActive();
  const isMobileWorkspace = isMobileWorkspaceActive();
  const canPickFolder =
    (!isWebWorkspace && !isMobileWorkspace) ||
    (isWebWorkspace && isFileSystemAccessSupported()) ||
    isMobileWorkspace;
  const canCreateOpfs = isWebWorkspace && isOpfsSupported();
  const sessions = useWorkspaceSessionStore(state => state.sessions);
  const activeSessionId = useWorkspaceSessionStore(
    state => state.activeSessionId,
  );
  const switching = useWorkspaceSessionStore(state => state.switching);
  const switchTo = useWorkspaceSessionStore(state => state.switchTo);
  const closeSession = useWorkspaceSessionStore(state => state.closeSession);
  const openNewSession = useWorkspaceSessionStore(state => state.openNew);
  const setupError =
    reconnect || !error
      ? null
      : error.startsWith('workspace.')
        ? t(error)
        : error;

  if (!isWorkspaceAvailable()) {
    return (
      <p className="text-sm text-gray-500">
        {t('settings.workspaceUnavailable')}
      </p>
    );
  }

  const closeOverlaysForPicker = () => {
    useUIStore.getState().closeSettingsModal();
    useUIStore.getState().closeWorkspaceModal();
  };

  const folderPickBackend = isWebWorkspace
    ? ('fsa' as const)
    : isMobileWorkspace
      ? ('saf' as const)
      : undefined;

  const handlePickLocalWorkspace = async () => {
    closeOverlaysForPicker();
    const ok = await openNewSession(
      folderPickBackend ? { backend: folderPickBackend } : undefined,
    );
    if (ok) {
      await loadAssets();
    }
  };

  const handleCreateBrowserWorkspace = async () => {
    closeOverlaysForPicker();
    const ok = await openNewSession({ backend: 'opfs' });
    if (ok) {
      await loadAssets();
    }
  };

  const handleCreateMobileWorkspace = async () => {
    closeOverlaysForPicker();
    const ok = await openNewSession();
    if (ok) {
      await loadAssets();
    }
  };

  const handleReplaceCurrentFolder = async () => {
    closeOverlaysForPicker();
    const ok = await pickWorkspace(
      folderPickBackend ? { backend: folderPickBackend } : undefined,
    );
    if (ok) {
      await loadAssets();
    }
  };

  const handleOpenSaved = async (sessionId: string) => {
    if (sessionId === activeSessionId && localActive) {
      useUIStore.getState().closeWorkspaceModal();
      return;
    }
    const ok = await switchTo(sessionId);
    if (ok) {
      useUIStore.getState().closeWorkspaceModal();
      await loadAssets();
    }
  };

  const handleRemoveSaved = (sessionId: string, title: string) => {
    if (
      !window.confirm(
        t('workspace.removeSavedConfirm').replace('{{name}}', title),
      )
    ) {
      return;
    }
    void closeSession(sessionId).then(() => loadAssets());
  };

  const handleClearWorkspace = () => {
    if (!window.confirm(t('workspace.clearConfirm'))) {
      return;
    }
    const ui = useUIStore.getState();
    ui.setSelectedFolderPath('');
    ui.closeWorkspaceModal();
    ui.closeSettingsModal();
    void clearWorkspace().then(() => loadAssets());
  };

  const localWorkspaceActions = (
    <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
      {isMobileWorkspace ? (
        <>
          <button
            type="button"
            onClick={() => void handleCreateMobileWorkspace()}
            disabled={loading || switching}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2 text-sm disabled:opacity-60 md:w-auto"
          >
            <FolderPlus size={16} />
            {loading
              ? t('workspace.picking')
              : t('workspace.createMobileWorkspace')}
          </button>
          <button
            type="button"
            onClick={() => void handlePickLocalWorkspace()}
            disabled={loading || switching}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 pix-btn-secondary px-4 py-2 text-sm disabled:opacity-60 md:w-auto"
          >
            <FolderOpen size={16} />
            {loading ? t('workspace.picking') : t('workspace.connectFolder')}
          </button>
        </>
      ) : null}

      {canPickFolder && !isMobileWorkspace ? (
        <>
          <button
            type="button"
            onClick={() => void handlePickLocalWorkspace()}
            disabled={loading || switching}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2 text-sm disabled:opacity-60 md:w-auto"
          >
            <FolderOpen size={16} />
            {loading ? t('workspace.picking') : t('workspace.openWorkspace')}
          </button>
          <button
            type="button"
            onClick={() => void handlePickLocalWorkspace()}
            disabled={loading || switching}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 pix-btn-secondary px-4 py-2 text-sm disabled:opacity-60 md:w-auto"
          >
            <FolderPlus size={16} />
            {loading
              ? t('workspace.picking')
              : t('workspace.createLocalWorkspace')}
          </button>
        </>
      ) : null}

      {canCreateOpfs && !canPickFolder ? (
        <button
          type="button"
          onClick={() => void handleCreateBrowserWorkspace()}
          disabled={loading || switching}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2 text-sm disabled:opacity-60 md:w-auto"
        >
          <FolderPlus size={16} />
          {loading ? t('workspace.picking') : t('workspace.createWorkspace')}
        </button>
      ) : null}
    </div>
  );

  const browserWorkspaceOption =
    canCreateOpfs && canPickFolder ? (
      <details className="mt-4 rounded-lg border border-gray-200 bg-white px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-gray-800">
          {t('workspace.browserWorkspaceOption')}
        </summary>
        <p className="mt-2 text-xs text-gray-500">
          {t('workspace.browserWorkspaceHint')}
        </p>
        <button
          type="button"
          onClick={() => void handleCreateBrowserWorkspace()}
          disabled={loading || switching}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-800 hover:bg-gray-100 disabled:opacity-50"
        >
          <FolderPlus size={16} />
          {loading ? t('workspace.picking') : t('workspace.createWorkspace')}
        </button>
      </details>
    ) : null;

  const savedList =
    sessions.length === 0 ? null : (
      <ul className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-200">
        {sessions.map(session => {
          const isCurrent = session.id === activeSessionId && localActive;
          return (
            <li key={session.id} className="flex items-center gap-2 px-3 py-2">
              <button
                type="button"
                className={`min-w-0 flex-1 truncate text-left text-sm hover:underline ${
                  isCurrent ? 'font-medium text-gray-900' : 'text-gray-900'
                }`}
                disabled={switching || busy || isCurrent}
                title={session.rootPath}
                onClick={() => void handleOpenSaved(session.id)}
              >
                {session.title || t('workspace.unnamed')}
                {isCurrent ? (
                  <span className="ml-2 text-xs font-normal text-gray-500">
                    {t('workspace.currentBadge')}
                  </span>
                ) : null}
              </button>
              {!isCurrent ? (
                <button
                  type="button"
                  className="inline-flex rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-red-600"
                  disabled={switching || busy}
                  aria-label={t('workspace.removeSaved').replace(
                    '{{name}}',
                    session.title || t('workspace.unnamed'),
                  )}
                  onClick={() =>
                    handleRemoveSaved(
                      session.id,
                      session.title || t('workspace.unnamed'),
                    )
                  }
                >
                  <Trash2 size={14} />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    );

  if (section === 'current') {
    if (!localActive) {
      return (
        <div className="space-y-3">
          {reconnect ? <WorkspaceReconnectCard /> : null}
          <p className="text-sm text-gray-500">
            {t('workspace.currentEmptyHint')}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            {t('workspace.currentSectionTitle')}
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            {t('workspace.currentSectionHint')}
          </p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          <p
            className="truncate text-sm font-medium text-gray-900"
            title={formatWorkspaceTitle(
              rootPath,
              displayName,
              rootDisplayPath,
              t,
            )}
          >
            {formatWorkspaceTitle(rootPath, displayName, rootDisplayPath, t)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700">
              {t('workspace.lastSync')}:{' '}
              {formatSyncTime(syncStatus?.lastSyncAt, t)}
            </span>
            {(syncStatus?.pendingPush ?? 0) > 0 && (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                {t('workspace.pendingPush', {
                  count: syncStatus?.pendingPush ?? 0,
                })}
              </span>
            )}
            {(syncStatus?.conflicts ?? 0) > 0 && (
              <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800">
                {t('workspace.conflicts', {
                  count: syncStatus?.conflicts ?? 0,
                })}
              </span>
            )}
          </div>
        </div>
        {syncOutcome &&
          (syncOutcome.kind === 'success' || syncOutcome.kind === 'info') && (
            <p className="text-xs text-green-700">
              {formatSyncOutcome(t, syncOutcome)}
            </p>
          )}
        {syncMessage && <p className="text-xs text-green-700">{syncMessage}</p>}
        {(error || (syncOutcome?.kind === 'error' && !error)) && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-red-600">
              {error ??
                (syncOutcome
                  ? formatSyncOutcome(t, syncOutcome)
                  : t('workspace.syncFailed'))}
            </p>
            <button
              type="button"
              className="text-xs text-red-700 hover:underline"
              onClick={clearError}
            >
              {t('workspace.dismiss')}
            </button>
          </div>
        )}
        {!hasRemote && (
          <p className="text-xs text-amber-700">
            {t('settings.workspaceNoRemoteHint')}
          </p>
        )}
        <div className="flex flex-col gap-2 md:flex-row md:flex-wrap">
          {canPickFolder ? (
            <button
              type="button"
              onClick={() => void handleReplaceCurrentFolder()}
              disabled={busy}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 hover:bg-gray-100 disabled:opacity-50 md:min-h-0 md:w-auto md:py-1.5"
            >
              <FolderSync size={16} />
              {loading ? t('workspace.picking') : t('workspace.switchFolder')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void scanWorkspace()}
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 hover:bg-gray-100 disabled:opacity-50 md:min-h-0 md:w-auto md:py-1.5"
          >
            <ScanSearch size={16} />
            {t('workspace.rescanFolder')}
          </button>
          <button
            type="button"
            onClick={handleClearWorkspace}
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50 md:min-h-0 md:w-auto md:py-1.5"
          >
            {t('workspace.clearWorkspace')}
          </button>
        </div>
        <p className="text-xs text-gray-500">
          {t('workspace.currentActionsHint')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {reconnect && !localActive ? <WorkspaceReconnectCard /> : null}
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          {t('workspace.localWorkspacesTitle')}
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          {reconnect && !localActive
            ? t('workspace.reconnectOrPickOther')
            : localActive
              ? t('workspace.localWorkspacesHintActive')
              : isMobileWorkspace
                ? t('workspace.setupHintMobile')
                : isWebWorkspace
                  ? t('workspace.localWorkspacesHintWeb')
                  : t('workspace.localWorkspacesHint')}
        </p>
      </div>
      {localWorkspaceActions}
      {browserWorkspaceOption}
      {sessions.length > 0 ? (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {t('workspace.savedWorkspaces')}
          </h4>
          <p className="mt-1 text-xs text-gray-500">
            {t('workspace.savedWorkspacesHint')}
          </p>
          {savedList}
        </div>
      ) : null}
      {setupError && !localActive ? (
        <p className="text-sm text-red-600" role="alert">
          {setupError}
        </p>
      ) : null}
    </div>
  );
};
