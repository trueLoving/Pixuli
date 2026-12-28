import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import React from 'react';
import type { FolderPullState } from '@/features/workspace/folderSyncUi';

interface FolderPullBannerProps {
  state: FolderPullState;
  t: (key: string, params?: Record<string, string | number>) => string;
  onRetry: () => void;
}

/** 进夹懒拉取：内容区非阻塞提示（进行中 / 失败重试） */
export const FolderPullBanner: React.FC<FolderPullBannerProps> = ({
  state,
  t,
  onRetry,
}) => {
  if (state.status === 'pulling') {
    return (
      <div
        className="folder-pull-banner folder-pull-banner--pulling"
        role="status"
        aria-live="polite"
      >
        <Loader2
          size={16}
          className="folder-pull-banner-icon animate-spin"
          aria-hidden
        />
        <span>{t('workspace.folderPulling')}</span>
      </div>
    );
  }

  return (
    <div className="folder-pull-banner folder-pull-banner--error" role="alert">
      <AlertTriangle
        size={16}
        className="folder-pull-banner-icon"
        aria-hidden
      />
      <span className="folder-pull-banner-text">
        {t('workspace.folderPullFailed')}
        {state.errorMessage ? (
          <span className="folder-pull-banner-detail">
            {state.errorMessage}
          </span>
        ) : null}
      </span>
      <button
        type="button"
        className="folder-pull-banner-retry"
        onClick={onRetry}
      >
        <RefreshCw size={14} aria-hidden />
        {t('workspace.folderPullRetry')}
      </button>
    </div>
  );
};
