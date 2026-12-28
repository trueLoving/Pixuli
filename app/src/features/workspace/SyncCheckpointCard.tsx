import type { SyncCheckpointMeta } from '@pixuli/core/vault';
import { History, Loader2, Trash2 } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAssetStore } from '@/features/library/assetStore';
import { runRestoreCheckpointWithFeedback } from '@/features/workspace/syncFeedback';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useI18n } from '@/i18n/useI18n';
import { showSuccess } from '@/ui/feedback/toast';

function formatCheckpointTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Sync Activity 附属：最近一次同步成功检查点的恢复 / 清除 */
export function SyncCheckpointCard({
  t,
}: {
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const { getCurrentLanguage } = useI18n();
  const mode = useWorkspaceStore(state => state.mode);
  const syncing = useWorkspaceStore(state => state.syncing);
  const getLatestCheckpointMeta = useWorkspaceStore(
    state => state.getLatestCheckpointMeta,
  );
  const clearCheckpoint = useWorkspaceStore(state => state.clearCheckpoint);
  const loadAssets = useAssetStore(state => state.loadAssets);
  const [meta, setMeta] = useState<SyncCheckpointMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [busy, setBusy] = useState(false);

  const refreshMeta = useCallback(async () => {
    setLoadingMeta(true);
    try {
      setMeta(await getLatestCheckpointMeta());
    } finally {
      setLoadingMeta(false);
    }
  }, [getLatestCheckpointMeta]);

  useEffect(() => {
    if (mode !== 'local') {
      setMeta(null);
      setLoadingMeta(false);
      return;
    }
    if (syncing) return;
    void refreshMeta();
  }, [mode, refreshMeta, syncing]);

  if (mode !== 'local') return null;

  const handleRestore = async () => {
    if (busy || syncing || !meta) return;
    if (!window.confirm(t('workspace.checkpoint.restoreConfirm'))) return;
    setBusy(true);
    try {
      await runRestoreCheckpointWithFeedback(t);
      await loadAssets();
      await refreshMeta();
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    if (busy || syncing || !meta) return;
    if (!window.confirm(t('workspace.checkpoint.clearConfirm'))) return;
    setBusy(true);
    try {
      await clearCheckpoint();
      showSuccess(t('workspace.checkpoint.clearDone'));
      await refreshMeta();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="sync-activity-card sync-activity-checkpoint"
      aria-labelledby="sync-checkpoint-title"
    >
      <div className="sync-activity-checkpoint-head">
        <h3
          id="sync-checkpoint-title"
          className="sync-activity-checkpoint-title"
        >
          {t('workspace.checkpoint.title')}
        </h3>
        <p className="sync-activity-checkpoint-hint">
          {t('workspace.checkpoint.hint')}
        </p>
      </div>

      {loadingMeta ? (
        <div className="sync-activity-checkpoint-status">
          <Loader2 size={16} className="animate-spin" aria-hidden />
          {t('workspace.checkpoint.loading')}
        </div>
      ) : !meta ? (
        <p className="sync-activity-checkpoint-empty">
          {t('workspace.checkpoint.empty')}
        </p>
      ) : (
        <div className="sync-activity-checkpoint-body">
          <div className="sync-activity-checkpoint-meta">
            <History
              size={18}
              className="sync-activity-checkpoint-icon pix-icon-accent"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className="sync-activity-checkpoint-label">
                {t('workspace.checkpoint.latestLabel')}
              </p>
              <p className="sync-activity-checkpoint-detail">
                {t('workspace.checkpoint.latestMeta', {
                  time: formatCheckpointTime(
                    meta.createdAt,
                    getCurrentLanguage(),
                  ),
                  files: meta.fileCount,
                  folders: meta.folderCount,
                })}
              </p>
            </div>
          </div>
          <div className="sync-activity-checkpoint-actions">
            <button
              type="button"
              disabled={busy || syncing}
              onClick={() => void handleRestore()}
              className="sync-activity-checkpoint-btn"
            >
              {busy || syncing ? (
                <Loader2 size={14} className="animate-spin" aria-hidden />
              ) : null}
              {t('workspace.checkpoint.restore')}
            </button>
            <button
              type="button"
              disabled={busy || syncing}
              onClick={() => void handleClear()}
              className="sync-activity-checkpoint-btn sync-activity-checkpoint-btn--danger"
            >
              <Trash2 size={14} aria-hidden />
              {t('workspace.checkpoint.clear')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
