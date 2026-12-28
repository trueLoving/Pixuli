import type { SyncPendingAction, SyncProgressPhase } from '@pixuli/core/vault';

export function formatBytes(size: number | undefined): string {
  if (size == null || Number.isNaN(size)) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function syncActionLabel(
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

export function syncPhaseLabel(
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
