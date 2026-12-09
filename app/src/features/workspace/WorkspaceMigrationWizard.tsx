import React, { useState } from 'react';
import { FolderOpen, FolderSync } from 'lucide-react';
import {
  isFileSystemAccessSupported,
  isMobileWorkspaceActive,
  isOpfsSupported,
  isWebWorkspaceActive,
} from '@/platforms/workspacePlatform';
import { useAssetStore } from '@/features/library/assetStore';
import { useSourceStore } from '@/features/settings/sourceStore';
import { WorkspaceReconnectCard } from '@/features/workspace/WorkspaceReconnectCard';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { runSyncWithFeedback } from './syncFeedback';

interface WorkspaceMigrationWizardProps {
  onComplete?: () => void;
  embedded?: boolean;
}

export const WorkspaceMigrationWizard: React.FC<
  WorkspaceMigrationWizardProps
> = ({ onComplete, embedded = false }) => {
  const { t } = useI18n();
  const sourceCount = useSourceStore(state => state.sources.length);
  const { pickWorkspace, loading, error, reconnect } = useWorkspaceStore();
  const loadAssets = useAssetStore(state => state.loadAssets);
  const [pullAfter, setPullAfter] = useState(false);
  const isWebWorkspace = isWebWorkspaceActive();
  const isMobileWorkspace = isMobileWorkspaceActive();
  const canPickFolder =
    (isWebWorkspace && isFileSystemAccessSupported()) || isMobileWorkspace;
  const canCreateOpfs = isWebWorkspace && isOpfsSupported();
  const displayError =
    reconnect || !error
      ? null
      : error.startsWith('workspace.')
        ? t(error)
        : error;

  const finish = async () => {
    await loadAssets();
    onComplete?.();
  };

  const handlePickLocal = async (backend?: 'opfs' | 'fsa' | 'saf') => {
    useUIStore.getState().closeSettingsModal();
    useUIStore.getState().closeWorkspaceModal();
    const ok = await pickWorkspace(backend ? { backend } : undefined);
    if (ok) {
      if (pullAfter) {
        await runSyncWithFeedback('pull', t);
      }
      await finish();
    }
  };

  return (
    <div
      className={
        embedded
          ? 'workspace-migration-embedded'
          : 'w-full px-4 sm:px-6 lg:px-8 py-8'
      }
    >
      <div
        className={`${embedded ? '' : 'max-w-lg mx-auto '}rounded-xl border pix-border-soft bg-white p-8 shadow-sm`.trim()}
      >
        <h2 className="text-lg font-semibold text-gray-900 mb-2">
          {t('workspace.migrationTitle')}
        </h2>
        <p className="text-sm text-gray-600 mb-6">
          {isMobileWorkspace
            ? t('workspace.migrationHintMobile', { count: sourceCount })
            : isWebWorkspace
              ? t('workspace.migrationHintWebLocal', { count: sourceCount })
              : t('workspace.migrationHint', { count: sourceCount })}
        </p>

        {reconnect ? (
          <WorkspaceReconnectCard
            onReconnected={() => void finish()}
            className="mb-4"
          />
        ) : null}

        <div className="rounded-lg border border-gray-200 p-4">
          <div className="flex items-start gap-3">
            <FolderOpen className="mt-0.5 shrink-0 pix-icon-brand" size={22} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-900">
                {isMobileWorkspace
                  ? t('workspace.migrationLocalTitleMobile')
                  : isWebWorkspace
                    ? t('workspace.migrationLocalTitleWeb')
                    : t('workspace.migrationLocalTitle')}
              </p>
              <p className="mt-1 text-xs text-gray-600">
                {isMobileWorkspace
                  ? t('workspace.migrationLocalHintMobile')
                  : isWebWorkspace
                    ? t('workspace.migrationLocalHintWeb')
                    : t('workspace.migrationLocalHint')}
              </p>
              <label className="mt-3 flex items-center gap-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={pullAfter}
                  onChange={event => setPullAfter(event.target.checked)}
                  className="rounded border-gray-300"
                />
                {t('workspace.migrationPullAfter')}
              </label>
              <div className="mt-3 flex flex-col gap-2">
                {isMobileWorkspace && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handlePickLocal()}
                      disabled={loading}
                      className="inline-flex w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2.5 text-sm disabled:opacity-60"
                    >
                      <FolderOpen size={16} />
                      {loading
                        ? t('workspace.picking')
                        : t('workspace.createMobileWorkspace')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePickLocal('saf')}
                      disabled={loading}
                      className="inline-flex w-full items-center justify-center gap-2 pix-btn-secondary px-4 py-2.5 text-sm disabled:opacity-60"
                    >
                      <FolderSync size={16} />
                      {loading
                        ? t('workspace.picking')
                        : t('workspace.connectFolder')}
                    </button>
                  </>
                )}
                {canPickFolder && isWebWorkspace && (
                  <button
                    type="button"
                    onClick={() => void handlePickLocal('fsa')}
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2.5 text-sm disabled:opacity-60"
                  >
                    <FolderSync size={16} />
                    {loading
                      ? t('workspace.picking')
                      : t('workspace.connectFolder')}
                  </button>
                )}
                {canCreateOpfs && (
                  <button
                    type="button"
                    onClick={() => void handlePickLocal('opfs')}
                    disabled={loading}
                    className={`inline-flex w-full items-center justify-center gap-2 disabled:opacity-60 ${
                      canPickFolder ? 'pix-btn-secondary' : 'pix-btn-primary'
                    }`}
                  >
                    <FolderOpen size={16} />
                    {loading
                      ? t('workspace.picking')
                      : t('workspace.createWorkspace')}
                  </button>
                )}
                {!isWebWorkspace && !isMobileWorkspace && (
                  <button
                    type="button"
                    onClick={() => void handlePickLocal()}
                    disabled={loading}
                    className="inline-flex w-full items-center justify-center gap-2 pix-btn-primary px-4 py-2.5 text-sm disabled:opacity-60"
                  >
                    <FolderOpen size={16} />
                    {loading
                      ? t('workspace.picking')
                      : t('workspace.migrationPickFolder')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {displayError && (
          <p className="mt-4 text-sm text-red-600" role="alert">
            {displayError}
          </p>
        )}
      </div>
    </div>
  );
};
