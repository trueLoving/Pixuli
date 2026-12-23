import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stringifyWorkspaceModeFile } from '../workspaceModeFile';

vi.mock('@/platforms/platform', () => ({
  getPlatform: () => 'web' as const,
}));

describe('workspace mode file persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('migrates the legacy mode into the file', async () => {
    localStorage.setItem('pixuli.workspaceMode.v1', 'local');
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceModeIo');
    await persist.hydrateWorkspaceMode();

    expect(persist.loadWorkspaceModePref()).toBe('local');
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_MODE_FILE_KEY) ?? '{}',
    );
    expect(stored.kind).toBe('pixuli-workspace-mode');
    expect(stored.mode).toBe('local');
  });

  it('prefers an existing file, including a cleared mode', async () => {
    localStorage.setItem('pixuli.workspaceMode.v1', 'local');
    const io = await import('../workspaceModeIo');
    localStorage.setItem(
      io.WEB_WORKSPACE_MODE_FILE_KEY,
      stringifyWorkspaceModeFile(null),
    );
    const persist = await import('../workspacePersist');
    await persist.hydrateWorkspaceMode();
    expect(persist.loadWorkspaceModePref()).toBeNull();
  });

  it('writes later mode changes to the file', async () => {
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceModeIo');
    const persistence = await import('../workspaceModePersistence');
    await persist.hydrateWorkspaceMode();
    persist.saveWorkspaceModePref('local');
    await persistence.whenWorkspaceModePersisted();

    expect(localStorage.getItem('pixuli.workspaceMode.v1')).toBeNull();
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_MODE_FILE_KEY) ?? '{}',
    );
    expect(stored.mode).toBe('local');
  });

  it('clears the mode in the file when the last workspace is cleared', async () => {
    const persist = await import('../workspacePersist');
    const io = await import('../workspaceModeIo');
    const modePersistence = await import('../workspaceModePersistence');
    const sessions = await import('../workspaceSessionsPersistence');
    const sessionPersist = await import('../workspacePersist');
    await persist.hydrateWorkspaceMode();
    await sessionPersist.hydrateWorkspaceSessions();
    persist.savePersistedWorkspace('/next', 'w2', 'Next');
    persist.saveWorkspaceModePref('local');
    persist.clearPersistedWorkspace();
    await modePersistence.whenWorkspaceModePersisted();
    await sessions.whenWorkspaceSessionsPersisted();

    expect(persist.loadWorkspaceModePref()).toBeNull();
    expect(localStorage.getItem('pixuli.workspaceMode.v1')).toBeNull();
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_MODE_FILE_KEY) ?? '{}',
    );
    expect(stored.mode).toBeNull();
  });

  it('does not overwrite an unreadable file', async () => {
    const io = await import('../workspaceModeIo');
    localStorage.setItem(io.WEB_WORKSPACE_MODE_FILE_KEY, '{broken');
    const persist = await import('../workspacePersist');
    const persistence = await import('../workspaceModePersistence');
    await persist.hydrateWorkspaceMode();
    persist.saveWorkspaceModePref('local');
    await persistence.whenWorkspaceModePersisted();
    expect(localStorage.getItem(io.WEB_WORKSPACE_MODE_FILE_KEY)).toBe(
      '{broken',
    );
    expect(localStorage.getItem('pixuli.workspaceMode.v1')).toBe('local');
  });
});
