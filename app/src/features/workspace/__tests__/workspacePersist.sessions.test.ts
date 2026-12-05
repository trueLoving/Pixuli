import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearPersistedWorkspace,
  loadPersistedWorkspace,
  loadWorkspaceSessionsState,
  savePersistedWorkspace,
} from '../workspacePersist';

describe('workspacePersist sessions dual-write', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('migrates legacy v1 into sessions on load', () => {
    localStorage.setItem(
      'pixuli.workspace.v1',
      JSON.stringify({
        rootPath: '/old',
        workspaceId: 'wid',
        folderLabel: 'Old',
      }),
    );

    const persist = loadPersistedWorkspace();
    expect(persist?.rootPath).toBe('/old');

    const sessions = loadWorkspaceSessionsState();
    expect(sessions.sessions).toHaveLength(1);
    expect(sessions.sessions[0].folderLabel).toBe('Old');
    expect(sessions.activeSessionId).toBe(sessions.sessions[0].id);
    expect(localStorage.getItem('pixuli.workspace-sessions.v1')).toBeTruthy();
  });

  it('savePersistedWorkspace upserts active session and keeps v1', () => {
    savePersistedWorkspace('/a', 'w1', 'A');
    savePersistedWorkspace('/a', 'w1', 'A2', '/abs/a');

    const sessions = loadWorkspaceSessionsState();
    expect(sessions.sessions).toHaveLength(1);
    expect(sessions.sessions[0].folderLabel).toBe('A2');
    expect(sessions.sessions[0].absolutePath).toBe('/abs/a');

    const v1 = JSON.parse(
      localStorage.getItem('pixuli.workspace.v1') ?? '{}',
    ) as { folderLabel?: string };
    expect(v1.folderLabel).toBe('A2');
  });

  it('clearPersistedWorkspace removes the active session', () => {
    savePersistedWorkspace('/a', 'w1', 'A');
    clearPersistedWorkspace();
    expect(loadPersistedWorkspace()).toBeNull();
    expect(loadWorkspaceSessionsState().sessions).toHaveLength(0);
  });
});
