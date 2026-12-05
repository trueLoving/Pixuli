import type { WorkspaceSessionRecord } from '@pixuli/core/workspace-session';
import { loadWorkspaceSessionsState } from '@/features/workspace/workspacePersist';
import { useWorkspaceSessionStore } from '@/features/workspace/workspaceSessionStore';
import { useAssetStore } from '@/features/library/assetStore';
import { create } from 'zustand';

export type WorkspaceSwitcherState = {
  open: boolean;
  /** 高亮项在 sessionIds 中的下标 */
  highlightIndex: number;
  sessionIds: string[];
  /** 打开切换器（已打开则忽略）；高亮落在当前工作区 */
  openSwitcher: () => boolean;
  moveHighlight: (direction: 1 | -1) => void;
  setHighlightIndex: (index: number) => void;
  cancel: () => void;
  /** 确认切换；可指定 sessionId，默认用当前高亮 */
  confirm: (sessionId?: string) => Promise<boolean>;
};

function orderedSessions(): WorkspaceSessionRecord[] {
  const state = loadWorkspaceSessionsState();
  return [...state.sessions].sort((a, b) => b.updatedAt - a.updatedAt);
}

function nextIndex(length: number, current: number, direction: 1 | -1): number {
  if (length <= 0) return 0;
  return (current + direction + length) % length;
}

export const useWorkspaceSwitcherStore = create<WorkspaceSwitcherState>(
  (set, get) => ({
    open: false,
    highlightIndex: 0,
    sessionIds: [],

    openSwitcher: () => {
      if (get().open) return true;
      const sessions = orderedSessions();
      if (sessions.length < 2) {
        return false;
      }

      const ids = sessions.map(session => session.id);
      const activeId = loadWorkspaceSessionsState().activeSessionId;
      const activeIndex = ids.findIndex(id => id === activeId);
      set({
        open: true,
        sessionIds: ids,
        highlightIndex: activeIndex >= 0 ? activeIndex : 0,
      });
      return true;
    },

    moveHighlight: direction => {
      const { open, sessionIds, highlightIndex } = get();
      if (!open || sessionIds.length === 0) return;
      set({
        highlightIndex: nextIndex(sessionIds.length, highlightIndex, direction),
      });
    },

    setHighlightIndex: index => {
      const { sessionIds } = get();
      if (index < 0 || index >= sessionIds.length) return;
      set({ highlightIndex: index });
    },

    cancel: () => {
      set({ open: false, highlightIndex: 0, sessionIds: [] });
    },

    confirm: async sessionId => {
      const { open, sessionIds, highlightIndex } = get();
      if (!open || sessionIds.length === 0) {
        get().cancel();
        return false;
      }
      const targetId = sessionId ?? sessionIds[highlightIndex];
      get().cancel();
      if (!targetId) return false;

      const activeId = loadWorkspaceSessionsState().activeSessionId;
      if (targetId === activeId) {
        return true;
      }

      const ok = await useWorkspaceSessionStore.getState().switchTo(targetId);
      if (ok) {
        await useAssetStore.getState().loadAssets();
      }
      return ok;
    },
  }),
);
