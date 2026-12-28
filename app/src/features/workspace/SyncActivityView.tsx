import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Loader2,
  RefreshCw,
  Settings,
} from 'lucide-react';
import React, { useMemo } from 'react';
import { useAssetStore } from '@/features/library/assetStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { useUIStore } from '@/stores/uiStore';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { SyncCheckpointCard } from './SyncCheckpointCard';
import {
  formatBytes,
  syncActionLabel,
  syncPhaseLabel,
} from './syncActivityLabels';
import { runSyncWithFeedback } from './syncFeedback';
import { formatSyncOutcome } from './syncOutcome';
import { formatSyncTargetLabel } from './syncTargetLabel';
import './SyncActivityView.css';

export type SyncDirectionChoice = 'pull' | 'push';

/**
 * Activity Bar 同步台：选方向 → 预览 → 进度 → 结果。
 * 同步不锁库；进行中可切走，栏上仍显示忙碌，再进来可回看进度。
 */
export function SyncActivityView({
  t,
}: {
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const loadSyncPreview = useWorkspaceStore(state => state.loadSyncPreview);
  const setSyncPullMode = useWorkspaceStore(state => state.setSyncPullMode);
  const backToSyncChoose = useWorkspaceStore(state => state.backToSyncChoose);
  const dismissSyncResult = useWorkspaceStore(state => state.dismissSyncResult);
  const syncing = useWorkspaceStore(state => state.syncing);
  const pendingPush = useWorkspaceStore(
    state => state.syncStatus?.pendingPush ?? 0,
  );
  const syncPanel = useWorkspaceStore(state => state.syncPanel);
  const syncProgress = useWorkspaceStore(state => state.syncProgress);
  const loadAssets = useAssetStore(state => state.loadAssets);
  const sources = useSourceStore(state => state.sources);
  const selectedSourceId = useSourceStore(state => state.selectedSourceId);
  const openSettingsModal = useUIStore(state => state.openSettingsModal);
  const preferPush = pendingPush > 0;
  const activeSource = selectedSourceId
    ? sources.find(item => item.id === selectedSourceId)
    : sources[0];
  const targetLabel = formatSyncTargetLabel(
    activeSource,
    t('settings.noSyncTarget'),
  );

  const step = syncPanel?.step ?? 'choose';
  const direction = syncPanel?.direction;
  const preview = syncPanel?.preview;
  const outcome = syncPanel?.outcome;
  const pullMode = syncPanel?.pullMode ?? 'lazy';
  const showPullModeChooser =
    direction === 'pull' &&
    preview &&
    !preview.legacyPull &&
    preview.pullFolderEstimate > 1;

  const title = useMemo(() => {
    if (step === 'preview') return t('workspace.syncPreviewTitle');
    if (step === 'running') return t('workspace.syncProgressTitle');
    if (step === 'result') return t('workspace.syncResultTitle');
    return t('workspace.syncChooseTitle');
  }, [step, t]);

  const handleChoose = (next: SyncDirectionChoice) => {
    if (syncing) return;
    void loadSyncPreview(next);
  };

  const handleConfirm = async () => {
    if (!direction || syncing) return;
    try {
      await runSyncWithFeedback(direction, t);
      await loadAssets();
    } catch {
      // outcome 已写入 syncPanel
    }
  };

  return (
    <div
      className="sync-activity"
      role="region"
      aria-labelledby="sync-activity-title"
    >
      <div className="sync-activity-inner">
        <header className="sync-activity-header">
          <div className="sync-activity-title-row">
            <span className="sync-activity-title-icon" aria-hidden>
              <RefreshCw size={18} />
            </span>
            <h2 id="sync-activity-title" className="sync-activity-title">
              {title}
            </h2>
          </div>
          <p className="sync-activity-target">
            {t('workspace.syncTo', { target: targetLabel })}
          </p>
          <button
            type="button"
            className="sync-activity-settings-link"
            onClick={() => openSettingsModal('sync')}
          >
            <Settings size={14} aria-hidden />
            {t('workspace.syncOpenSettings')}
          </button>
        </header>

        <div className="sync-activity-card">
          {step === 'choose' ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-500">
                {preferPush
                  ? t('workspace.syncChooseHintPending', { count: pendingPush })
                  : t('workspace.syncChooseHint')}
              </p>

              {(preferPush
                ? (['push', 'pull'] as const)
                : (['pull', 'push'] as const)
              ).map(item => {
                const isPush = item === 'push';
                return (
                  <button
                    key={item}
                    type="button"
                    disabled={syncing}
                    onClick={() => handleChoose(item)}
                    className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left transition-colors pix-hover-card disabled:opacity-50 ${
                      preferPush && isPush
                        ? 'border-[var(--pix-violet,#7c6cf0)] bg-[var(--pix-violet-soft,#ede9fe)]/40'
                        : 'border-gray-200'
                    }`}
                  >
                    {isPush ? (
                      <CloudUpload
                        size={22}
                        className="mt-0.5 shrink-0 pix-icon-accent"
                        aria-hidden
                      />
                    ) : (
                      <CloudDownload
                        size={22}
                        className="mt-0.5 shrink-0 pix-icon-accent"
                        aria-hidden
                      />
                    )}
                    <span>
                      <span className="block text-sm font-medium text-gray-900">
                        {isPush
                          ? t('workspace.syncPushOption')
                          : t('workspace.syncPullOption')}
                      </span>
                      <span className="mt-0.5 block text-xs text-gray-500">
                        {isPush
                          ? t('workspace.syncPushHint')
                          : t('workspace.syncPullHint')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {step === 'preview' ? (
            <div className="space-y-4">
              <p className="text-sm text-gray-800">
                <span className="text-gray-500">
                  {direction === 'push'
                    ? t('workspace.syncPushOption')
                    : t('workspace.syncPullOption')}
                </span>
              </p>

              {syncPanel?.previewLoading ? (
                <div
                  className="flex items-center gap-2 text-sm text-gray-600"
                  role="status"
                >
                  <Loader2
                    size={18}
                    className="animate-spin pix-icon-accent"
                    aria-hidden
                  />
                  {t('workspace.syncPreviewLoading')}
                </div>
              ) : null}

              {syncPanel?.previewError ? (
                <p className="text-sm text-red-600">{syncPanel.previewError}</p>
              ) : null}

              {preview && direction === 'push' ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    {t('workspace.syncPreviewPushCount', {
                      count: preview.pendingPush.length,
                    })}
                  </p>
                  {preview.pendingPush.length === 0 ? (
                    <p className="text-sm text-gray-500">
                      {t('workspace.syncNothingToPush')}
                    </p>
                  ) : (
                    <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                      {preview.pendingPush.map(item => (
                        <li
                          key={`${item.action}:${item.relativePath}`}
                          className="flex items-start justify-between gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50"
                        >
                          <span className="min-w-0 break-all text-gray-900">
                            {item.relativePath}
                          </span>
                          <span className="shrink-0 text-xs text-gray-500">
                            {syncActionLabel(item.action, t)}
                            {item.size != null
                              ? ` · ${formatBytes(item.size)}`
                              : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {preview && direction === 'pull' ? (
                <div className="space-y-2">
                  {preview.legacyPull ? (
                    <p className="text-sm text-gray-600">
                      {t('workspace.syncPreviewPullLegacy')}
                    </p>
                  ) : (
                    <p className="text-sm text-gray-600">
                      {t('workspace.syncPreviewPullEstimate', {
                        count: preview.pullFolderEstimate,
                      })}
                    </p>
                  )}
                  {showPullModeChooser ? (
                    <fieldset className="space-y-2 rounded-lg border border-gray-200 p-3">
                      <legend className="px-1 text-xs font-medium uppercase tracking-wide text-gray-500">
                        {t('workspace.syncPullModeLabel')}
                      </legend>
                      <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 hover:bg-gray-50">
                        <input
                          type="radio"
                          name="sync-pull-mode"
                          className="mt-1"
                          checked={pullMode === 'lazy'}
                          disabled={syncing}
                          onChange={() => setSyncPullMode('lazy')}
                        />
                        <span>
                          <span className="block text-sm text-gray-900">
                            {t('workspace.syncPullModeLazy')}
                          </span>
                          <span className="mt-0.5 block text-xs text-gray-500">
                            {t('workspace.syncPullModeLazyHint')}
                          </span>
                        </span>
                      </label>
                      <label className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1 hover:bg-gray-50">
                        <input
                          type="radio"
                          name="sync-pull-mode"
                          className="mt-1"
                          checked={pullMode === 'all-dirty'}
                          disabled={syncing}
                          onChange={() => setSyncPullMode('all-dirty')}
                        />
                        <span>
                          <span className="block text-sm text-gray-900">
                            {t('workspace.syncPullModeAll')}
                          </span>
                          <span className="mt-0.5 block text-xs text-gray-500">
                            {t('workspace.syncPullModeAllHint')}
                          </span>
                        </span>
                      </label>
                    </fieldset>
                  ) : null}
                  {preview.dirtyFolders.length > 0 ? (
                    <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                      {preview.dirtyFolders.map(folder => (
                        <li
                          key={folder || '/'}
                          className="rounded px-2 py-1.5 text-sm text-gray-800"
                        >
                          {folder || '/'}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {preview.conflicts > 0 ? (
                    <p className="text-xs text-amber-700">
                      {t('workspace.conflicts', { count: preview.conflicts })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => backToSyncChoose()}
                  disabled={syncing || Boolean(syncPanel?.previewLoading)}
                  className="rounded-lg px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                >
                  {t('workspace.syncBack')}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirm()}
                  disabled={
                    syncing ||
                    Boolean(syncPanel?.previewLoading) ||
                    Boolean(syncPanel?.previewError) ||
                    (direction === 'push' &&
                      (preview?.pendingPush.length ?? 0) === 0)
                  }
                  className="rounded-lg bg-[var(--pix-violet,#7c6cf0)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-40"
                >
                  {t('workspace.syncConfirm')}
                </button>
              </div>
            </div>
          ) : null}

          {step === 'running' ? (
            <div className="space-y-4" role="status" aria-live="polite">
              <div className="flex items-center gap-3">
                <Loader2
                  size={28}
                  className="animate-spin pix-icon-accent"
                  aria-hidden
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    {syncProgress
                      ? syncPhaseLabel(syncProgress.phase, t)
                      : t('workspace.syncing')}
                  </p>
                  {syncProgress && syncProgress.total > 0 ? (
                    <p className="mt-0.5 text-xs text-gray-500">
                      {t('workspace.syncProgressCount', {
                        completed: syncProgress.completed,
                        total: syncProgress.total,
                      })}
                    </p>
                  ) : null}
                </div>
              </div>
              {syncProgress?.currentPath ? (
                <p className="break-all rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-800">
                  {t('workspace.syncProgressCurrent', {
                    path: syncProgress.currentPath,
                  })}
                </p>
              ) : null}
              <p className="text-xs text-gray-500">
                {t('workspace.syncProgressDismissHint')}
              </p>
            </div>
          ) : null}

          {step === 'result' && outcome ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                {outcome.kind === 'error' ? (
                  <AlertTriangle
                    size={22}
                    className="mt-0.5 shrink-0 text-red-600"
                    aria-hidden
                  />
                ) : (
                  <CheckCircle2
                    size={22}
                    className="mt-0.5 shrink-0 text-green-600"
                    aria-hidden
                  />
                )}
                <p
                  className={`text-sm font-medium ${
                    outcome.kind === 'error'
                      ? 'text-red-700'
                      : outcome.kind === 'info'
                        ? 'text-gray-700'
                        : 'text-green-800'
                  }`}
                >
                  {formatSyncOutcome(t, outcome)}
                </p>
              </div>

              {outcome.errors && outcome.errors.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    {t('workspace.syncResultErrors', {
                      count: outcome.errors.length,
                    })}
                  </p>
                  <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-red-100 bg-red-50/50 p-2">
                    {outcome.errors.map(item => (
                      <li
                        key={`${item.path}:${item.message}`}
                        className="px-2 py-1.5 text-sm text-red-800"
                      >
                        <span className="break-all font-medium">
                          {item.path}
                        </span>
                        {item.message ? (
                          <span className="mt-0.5 block break-all text-xs text-red-700/90">
                            {item.message}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {outcome.conflicts && outcome.conflicts.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                    {t('workspace.syncResultConflicts', {
                      count: outcome.conflicts.length,
                    })}
                  </p>
                  <ul className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-amber-100 bg-amber-50/50 p-2">
                    {outcome.conflicts.map(item => (
                      <li
                        key={item.path}
                        className="break-all px-2 py-1.5 text-sm text-amber-900"
                      >
                        {item.path}
                        {item.message ? (
                          <span className="mt-0.5 block text-xs opacity-80">
                            {item.message}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex items-center justify-end pt-2">
                <button
                  type="button"
                  onClick={() => dismissSyncResult()}
                  className="rounded-lg bg-[var(--pix-violet,#7c6cf0)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
                >
                  {t('workspace.dismiss')}
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <SyncCheckpointCard t={t} />
      </div>
    </div>
  );
}
