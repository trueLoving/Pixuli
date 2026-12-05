import {
  getActiveWorkspaceSession,
  patchWorkspaceSession,
} from '@pixuli/core/workspace-session';
import {
  loadWorkspaceSessionsState,
  saveWorkspaceSessionsState,
} from '@/features/workspace/workspacePersist';

/** 将远端源绑定到当前活动工作区会话 */
export function bindSourceToActiveSession(sourceId: string): void {
  if (!sourceId.trim()) return;
  const state = loadWorkspaceSessionsState();
  const active = getActiveWorkspaceSession(state);
  if (!active) return;
  if (active.boundSourceIds.includes(sourceId)) return;
  saveWorkspaceSessionsState(
    patchWorkspaceSession(state, active.id, {
      boundSourceIds: [...active.boundSourceIds, sourceId],
    }),
  );
}

/** 从所有会话解绑某远端源 */
export function unbindSourceFromAllSessions(sourceId: string): void {
  const state = loadWorkspaceSessionsState();
  let next = state;
  for (const session of state.sessions) {
    if (!session.boundSourceIds.includes(sourceId)) continue;
    next = patchWorkspaceSession(next, session.id, {
      boundSourceIds: session.boundSourceIds.filter(id => id !== sourceId),
      selectedSourceId:
        session.selectedSourceId === sourceId ? null : session.selectedSourceId,
    });
  }
  if (next !== state) {
    saveWorkspaceSessionsState(next);
  }
}

/**
 * 解析本会话应同步到 vault 的源 id。
 * - 已有 boundSourceIds → 用之
 * - 否则从 vault 已有 bindings 迁移
 * - 仅单会话遗留场景：绑定全部全局源一次
 */
export function resolveBoundSourceIdsForActiveSession(input: {
  vaultBindingIds: string[];
  allSourceIds: string[];
}): string[] {
  const state = loadWorkspaceSessionsState();
  const active = getActiveWorkspaceSession(state);
  if (!active) return [];

  if (active.boundSourceIds.length > 0) {
    return active.boundSourceIds.filter(id => input.allSourceIds.includes(id));
  }

  const fromVault = input.vaultBindingIds.filter(id =>
    input.allSourceIds.includes(id),
  );
  if (fromVault.length > 0) {
    saveWorkspaceSessionsState(
      patchWorkspaceSession(state, active.id, {
        boundSourceIds: fromVault,
      }),
    );
    return fromVault;
  }

  if (state.sessions.length === 1 && input.allSourceIds.length > 0) {
    saveWorkspaceSessionsState(
      patchWorkspaceSession(state, active.id, {
        boundSourceIds: [...input.allSourceIds],
      }),
    );
    return [...input.allSourceIds];
  }

  return [];
}
