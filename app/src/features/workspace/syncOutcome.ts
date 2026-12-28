import type { SyncConflict, SyncRunResult } from '@pixuli/core/vault';

export type SyncOutcomePart = {
  key: string;
  params?: Record<string, number>;
};

export type SyncPathIssue = {
  path: string;
  message: string;
};

export type SyncRunOutcome = {
  kind: 'success' | 'info' | 'error';
  parts: SyncOutcomePart[];
  /** 引擎/网络等无 i18n 键时的原文 */
  rawMessage?: string;
  /** 按路径的失败项（结果态展开） */
  errors?: SyncPathIssue[];
  /** 按路径的冲突项 */
  conflicts?: SyncPathIssue[];
  pushed?: number;
  pulled?: number;
};

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export function formatSyncOutcome(
  t: TranslateFn,
  outcome: SyncRunOutcome,
): string {
  if (outcome.rawMessage && (!outcome.errors || outcome.errors.length === 0)) {
    return outcome.rawMessage;
  }
  if (outcome.parts.length === 0) {
    return t('workspace.syncFailed');
  }
  const joiner = t('workspace.syncMessageJoin');
  return outcome.parts.map(part => t(part.key, part.params)).join(joiner);
}

function mapConflicts(conflicts: SyncConflict[]): SyncPathIssue[] {
  return conflicts.map(item => ({
    path: item.relativePath,
    message: item.message ?? '',
  }));
}

export function buildSyncResultOutcome(result: {
  pushed: number;
  pulled: number;
  conflicts: { length: number } | SyncConflict[];
  errors?: Array<{ path: string; message: string }>;
  skipped?: boolean;
  dirtyFolders?: string[];
}): SyncRunOutcome {
  const conflictList = Array.isArray(result.conflicts)
    ? mapConflicts(result.conflicts)
    : [];
  const conflictCount = Array.isArray(result.conflicts)
    ? result.conflicts.length
    : result.conflicts.length;

  if (
    result.skipped &&
    result.pushed === 0 &&
    result.pulled === 0 &&
    !(result.dirtyFolders && result.dirtyFolders.length > 0)
  ) {
    return {
      kind: 'info',
      parts: [{ key: 'workspace.syncNoChanges' }],
      pushed: 0,
      pulled: 0,
      errors: result.errors,
      conflicts: conflictList,
    };
  }

  const parts: SyncOutcomePart[] = [];
  if (result.pushed > 0) {
    parts.push({
      key: 'workspace.syncPushed',
      params: { count: result.pushed },
    });
  }
  if (result.pulled > 0) {
    parts.push({
      key: 'workspace.syncPulled',
      params: { count: result.pulled },
    });
  }
  if (result.dirtyFolders && result.dirtyFolders.length > 0) {
    parts.push({
      key: 'workspace.syncFoldersPending',
      params: { count: result.dirtyFolders.length },
    });
  }
  if (conflictCount > 0) {
    parts.push({
      key: 'workspace.syncConflicts',
      params: { count: conflictCount },
    });
  }
  if (parts.length === 0) {
    return {
      kind: 'info',
      parts: [{ key: 'workspace.syncNoChanges' }],
      pushed: result.pushed,
      pulled: result.pulled,
      errors: result.errors,
      conflicts: conflictList,
    };
  }
  const kind =
    conflictCount > 0 && result.pushed === 0 && result.pulled === 0
      ? 'info'
      : 'success';
  return {
    kind,
    parts,
    pushed: result.pushed,
    pulled: result.pulled,
    errors: result.errors,
    conflicts: conflictList,
  };
}

export function buildSyncErrorOutcome(
  result: Pick<SyncRunResult, 'errors' | 'conflicts' | 'pushed' | 'pulled'>,
): SyncRunOutcome {
  return {
    kind: 'error',
    parts: [{ key: 'workspace.syncFailed' }],
    rawMessage: result.errors.map(item => item.message).join('；'),
    errors: result.errors,
    conflicts: mapConflicts(result.conflicts),
    pushed: result.pushed,
    pulled: result.pulled,
  };
}
