import type { WorkspaceSessionRecord } from '@pixuli/core/workspace-session';
import {
  loadWorkspaceSessionsState,
  subscribeWorkspaceSessions,
} from '@/features/workspace/workspacePersist';
import {
  closeWorkspaceSession,
  openNewWorkspaceSession,
  switchWorkspaceSession,
} from '@/features/workspace/workspaceSessionActions';
import { useWorkspaceStore } from '@/features/workspace/workspaceStore';
import { create } from 'zustand';

type WorkspaceSessionStoreState = {
  sessions: WorkspaceSessionRecord[];
  activeSessionId: string | null;
  switching: boolean;
  refreshFromPersist: () => void;
  switchTo: (sessionId: string) => Promise<boolean>;
  closeSession: (sessionId: string) => Promise<void>;
  openNew: (options?: { backend?: 'opfs' | 'fsa' | 'saf' }) => Promise<boolean>;
};

function snapshotFromPersist(): Pick<
  WorkspaceSessionStoreState,
  'sessions' | 'activeSessionId'
> {
  const state = loadWorkspaceSessionsState();
  return {
    sessions: state.sessions,
    activeSessionId: state.activeSessionId,
  };
}

export const useWorkspaceSessionStore = create<WorkspaceSessionStoreState>(
  (set, get) => ({
    ...snapshotFromPersist(),
    switching: false,

    refreshFromPersist: () => {
      set(snapshotFromPersist());
    },

    switchTo: async sessionId => {
      if (get().switching) return false;
      set({ switching: true });
      try {
        const ok = await switchWorkspaceSession(
          sessionId,
          useWorkspaceStore.getState,
          useWorkspaceStore.setState,
        );
        get().refreshFromPersist();
        return ok;
      } finally {
        set({ switching: false });
      }
    },

    closeSession: async sessionId => {
      if (get().switching) return;
      set({ switching: true });
      try {
        await closeWorkspaceSession(
          sessionId,
          useWorkspaceStore.getState,
          useWorkspaceStore.setState,
        );
        get().refreshFromPersist();
      } finally {
        set({ switching: false });
      }
    },

    openNew: async options => {
      if (get().switching) return false;
      set({ switching: true });
      try {
        const ok = await openNewWorkspaceSession(
          useWorkspaceStore.getState,
          useWorkspaceStore.setState,
          options,
        );
        get().refreshFromPersist();
        return ok;
      } finally {
        set({ switching: false });
      }
    },
  }),
);

subscribeWorkspaceSessions(() => {
  useWorkspaceSessionStore.getState().refreshFromPersist();
});
