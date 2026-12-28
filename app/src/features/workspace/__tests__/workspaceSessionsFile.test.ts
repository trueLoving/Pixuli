import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stringifyWorkspaceSessionsFile } from '@pixuli/core/workspace-session';

vi.mock('@/platforms/platform', () => ({
  getPlatform: () => 'web' as const,
}));

const session = {
  id: 'sess_1',
  title: '旅行素材',
  rootPath: '/libs/travel',
  workspaceId: 'wid',
  selectedFolderPath: '',
  selectedSourceId: null,
  boundSourceIds: [],
  sceneProfileId: null,
  createdAt: 1,
  updatedAt: 1,
};

describe('workspace sessions file persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('migrates legacy sessions into the file', async () => {
    localStorage.setItem(
      'pixuli.workspace-sessions.v1',
      JSON.stringify({
        version: 1,
        activeSessionId: 'sess_1',
        sessions: [session],
      }),
    );
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceSessionsIo');
    await persist.hydrateWorkspaceSessions();

    expect(
      persist.loadWorkspaceSessionsState().sessions.map(item => item.id),
    ).toEqual(['sess_1']);
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY) ?? '{}',
    );
    expect(stored.kind).toBe('pixuli-workspace-sessions');
    expect(stored.sessions[0].rootPath).toBe('/libs/travel');
  });

  it('migrates the legacy single workspace', async () => {
    localStorage.setItem(
      'pixuli.workspace.v1',
      JSON.stringify({ rootPath: '/old', workspaceId: 'wid' }),
    );
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceSessionsIo');
    await persist.hydrateWorkspaceSessions();
    expect(persist.loadWorkspaceSessionsState().sessions[0]?.rootPath).toBe(
      '/old',
    );
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY) ?? '{}',
    );
    expect(stored.sessions).toHaveLength(1);
  });

  it('prefers an existing file, including an empty list', async () => {
    localStorage.setItem(
      'pixuli.workspace-sessions.v1',
      JSON.stringify({
        version: 1,
        activeSessionId: 'sess_1',
        sessions: [session],
      }),
    );
    const io = await import('../workspaceSessionsIo');
    localStorage.setItem(
      io.WEB_WORKSPACE_SESSIONS_FILE_KEY,
      stringifyWorkspaceSessionsFile({
        version: 1,
        activeSessionId: null,
        sessions: [],
      }),
    );
    const persist = await import('../workspacePersist');
    await persist.hydrateWorkspaceSessions();
    expect(persist.loadWorkspaceSessionsState().sessions).toEqual([]);
    expect(persist.loadPersistedWorkspace()).toBeNull();
  });

  it('does not restore a stale legacy workspace when the file is empty', async () => {
    localStorage.setItem(
      'pixuli.workspace.v1',
      JSON.stringify({ rootPath: '/old', workspaceId: 'wid' }),
    );
    const io = await import('../workspaceSessionsIo');
    localStorage.setItem(
      io.WEB_WORKSPACE_SESSIONS_FILE_KEY,
      stringifyWorkspaceSessionsFile({
        version: 1,
        activeSessionId: null,
        sessions: [],
      }),
    );
    const persist = await import('../workspacePersist');
    await persist.hydrateWorkspaceSessions();
    expect(persist.loadPersistedWorkspace()).toBeNull();
    expect(persist.loadWorkspaceSessionsState().sessions).toEqual([]);
  });

  it('writes session changes to the file', async () => {
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceSessionsIo');
    const persistence = await import('../workspaceSessionsPersistence');
    await persist.hydrateWorkspaceSessions();
    persist.savePersistedWorkspace('/next', 'w2', 'Next');
    await persistence.whenWorkspaceSessionsPersisted();

    expect(localStorage.getItem('pixuli.workspace-sessions.v1')).toBeNull();
    expect(localStorage.getItem('pixuli.workspace.v1')).toBeNull();
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY) ?? '{}',
    );
    expect(
      stored.sessions.map((item: { rootPath: string }) => item.rootPath),
    ).toEqual(['/next']);
  });

  it('writes an empty file when the last session is cleared', async () => {
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceSessionsIo');
    const persistence = await import('../workspaceSessionsPersistence');
    await persist.hydrateWorkspaceSessions();
    persist.savePersistedWorkspace('/next', 'w2', 'Next');
    persist.clearPersistedWorkspace();
    await persistence.whenWorkspaceSessionsPersisted();

    expect(persist.loadWorkspaceSessionsState().sessions).toEqual([]);
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY) ?? '{}',
    );
    expect(stored.sessions).toEqual([]);
  });

  it('does not overwrite an unreadable file', async () => {
    const io = await import('../workspaceSessionsIo');
    localStorage.setItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY, '{broken');
    const persist = await import('../workspacePersist');
    const persistence = await import('../workspaceSessionsPersistence');
    await persist.hydrateWorkspaceSessions();
    persist.savePersistedWorkspace('/next', 'w2', 'Next');
    await persistence.whenWorkspaceSessionsPersisted();
    expect(localStorage.getItem(io.WEB_WORKSPACE_SESSIONS_FILE_KEY)).toBe(
      '{broken',
    );
  });
});
