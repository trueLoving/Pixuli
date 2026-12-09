import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
} from '@pixuli/core/workspace-session';
import {
  loadWorkspaceSessionsState,
  saveWorkspaceSessionsState,
} from '../workspacePersist';

vi.mock('../workspaceRuntime', () => ({
  resetWorkspaceRuntime: vi.fn(),
  getWorkspaceVault: vi.fn(),
  resetWorkspaceSyncEngineOnly: vi.fn(),
}));

vi.mock('../workspaceSetupService', async importOriginal => {
  const actual =
    await importOriginal<typeof import('../workspaceSetupService')>();
  return {
    ...actual,
    openVaultWithRoot: vi.fn(),
    cleanupDetachedWorkspaceRoot: vi.fn(),
    cleanupFsaWorkspaceRoot: vi.fn(),
    cleanupMobileSandboxRoot: vi.fn(),

    refreshAndPersistRootDisplayPath: vi.fn(
      async (_root: string | null, apply: (path: string | null) => void) => {
        apply('/display');
      },
    ),
    pickWorkspace: vi.fn(),
  };
});

describe('workspace session persist helpers used by UI', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps multiple sessions when activating different roots', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      folderLabel: 'A',
    });
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/b',
      workspaceId: '2',
      folderLabel: 'B',
    });
    saveWorkspaceSessionsState(state);
    const loaded = loadWorkspaceSessionsState();
    expect(loaded.sessions).toHaveLength(2);
    expect(loaded.activeSessionId).toBe(
      loaded.sessions.find(s => s.rootPath === '/b')?.id,
    );
  });
});
