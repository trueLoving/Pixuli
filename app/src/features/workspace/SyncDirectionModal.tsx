import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Loader2,
  X,
} from 'lucide-react';
import React, { useMemo } from 'react';
import { useEscapeKey } from '@/ui';
import { useI18n } from '@/i18n/useI18n';
import { useAssetStore } from '@/features/library/assetStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { useUIStore } from '@/stores/uiStore';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { runSyncWithFeedback } from './syncFeedback';
import { formatSyncOutcome } from './syncOutcome';
import { formatSyncTargetLabel } from './syncTargetLabel';
import type { SyncPendingAction, SyncProgressPhase } from '@pixuli/core/vault';

export type SyncDirectionChoice = 'pull' | 'push';

function formatBytes(size: number | undefined): string {
  if (size == null || Number.isNaN(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function actionLabel(
  action: SyncPendingAction,
  t: (key: string) => string,
): string {
  switch (action) {
    case 'upload':
      return t('workspace.syncActionUpload');
    case 'update':
      return t('workspace.syncActionUpdate');
    case 'delete':
      return t('workspace.syncActionDelete');
    case 'metadata':
      return t('workspace.syncActionMetadata');
    default:
      return action;
  }
}

function phaseLabel(
  phase: SyncProgressPhase,
  t: (key: string) => string,
): string {
  switch (phase) {
    case 'negotiate':
      return t('workspace.syncPhaseNegotiate');
    case 'pull':
      return t('workspace.syncPhasePull');
    case 'push':
      return t('workspace.syncPhasePush');
    default:
      return t('workspace.syncing');
  }
}

/**
 * 同步面板：选方向 → 预览清单 → 进行中进度 → 结果明细。
 * 同步不锁库；进行中可关闭，活动栏仍显示忙碌，再打开可回看进度。
 */
export const SyncDirectionModal: React.FC = () => {
  const { t } = useI18n();
  const isOpen = useUIStore(state => state.showSyncDirectionModal);
  const closeSyncPanel = useWorkspaceStore(state => state.closeSyncPanel);
  const loadSyncPreview = useWorkspaceStore(state => state.loadSyncPreview);
  const backToSyncChoose = useWorkspaceStore(state => state.backToSyncChoose);
  const syncing = useWorkspaceStore(state => state.syncing);
  const pendingPush = useWorkspaceStore(
    state => state.syncStatus?.pendingPush ?? 0,
  );
  const syncPanel = useWorkspaceStore(state => state.syncPanel);
  const syncProgress = useWorkspaceStore(state => state.syncProgress);
  const loadAssets = useAssetStore(state => state.loadAssets);
  const sources = useSourceStore(state => state.sources);
  const selectedSourceId = useSourceStore(state => state.selectedSourceId);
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

  const title = useMemo(() => {
    if (step === 'preview') return t('workspace.syncPreviewTitle');
    if (step === 'running') return t('workspace.syncProgressTitle');
    if (step === 'result') return t('workspace.syncResultTitle');
    return t('workspace.syncChooseTitle');
  }, [step, t]);

  useEscapeKey(() => {
    if (!isOpen) return;
    if (step === 'preview' && !syncing) {
      backToSyncChoose();
      return;
    }
    if (step === 'running') {
      closeSyncPanel();
      return;
    }
    closeSyncPanel();
  }, isOpen);

  if (!isOpen) return null;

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

  const canDismissOverlay =
    step === 'choose' ||
    step === 'preview' ||
    step === 'result' ||
    step === 'running';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-direction-title"
      onClick={() => {
        if (canDismissOverlay) closeSyncPanel();
      }}
    >
      <div
        className="relative flex max-h-[min(85vh,640px)] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-white shadow-xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <h2
            id="sync-direction-title"
            className="text-lg font-semibold text-gray-900"
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={() => closeSyncPanel()}
            className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
            aria-label={t('settings.close')}
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {step === 'choose' ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-500">
                {preferPush
                  ? t('workspace.syncChooseHintPending', { count: pendingPush })
                  : t('workspace.syncChooseHint')}
              </p>
              <p className="text-sm text-gray-800">
                {t('workspace.syncTo', { target: targetLabel })}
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
                {t('workspace.syncTo', { target: targetLabel })}
                <span className="ml-2 text-gray-500">
                  ·{' '}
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
                            {actionLabel(item.action, t)}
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
                      ? phaseLabel(syncProgress.phase, t)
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
            </div>
          ) : null}
        </div>

        {step === 'preview' ? (
          <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-5 py-3">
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
        ) : null}

        {step === 'result' ? (
          <div className="flex items-center justify-end gap-2 border-t border-gray-200 px-5 py-3">
            <button
              type="button"
              onClick={() => closeSyncPanel()}
              className="rounded-lg bg-[var(--pix-violet,#7c6cf0)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              {t('workspace.dismiss')}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
