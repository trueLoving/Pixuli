import { beforeEach, describe, expect, it } from 'vitest';
import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
  getActiveWorkspaceSession,
  patchWorkspaceSession,
} from '@pixuli/core/workspace-session';
import {
  loadWorkspaceSessionsState,
  saveWorkspaceSessionsState,
} from '../workspacePersist';
import {
  bindSourceToActiveSession,
  resolveBoundSourceIdsForActiveSession,
  unbindSourceFromAllSessions,
} from '../workspaceSessionBindings';

describe('workspaceSessionBindings', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('binds and unbinds sources on the active session only', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
    });
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/b',
      workspaceId: '2',
    });
    saveWorkspaceSessionsState(state);

    bindSourceToActiveSession('src-1');
    const afterBind = loadWorkspaceSessionsState();
    const active = getActiveWorkspaceSession(afterBind);
    expect(active?.rootPath).toBe('/b');
    expect(active?.boundSourceIds).toEqual(['src-1']);
    expect(
      afterBind.sessions.find(session => session.rootPath === '/a')
        ?.boundSourceIds,
    ).toEqual([]);

    unbindSourceFromAllSessions('src-1');
    expect(
      getActiveWorkspaceSession(loadWorkspaceSessionsState())?.boundSourceIds,
    ).toEqual([]);
  });

  it('uses session bounds and does not leak all sources into a new empty session', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      boundSourceIds: ['src-a'],
    });
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/b',
      workspaceId: '2',
      boundSourceIds: [],
    });
    saveWorkspaceSessionsState(state);

    expect(
      resolveBoundSourceIdsForActiveSession({
        vaultBindingIds: [],
        allSourceIds: ['src-a', 'src-b'],
      }),
    ).toEqual([]);
  });

  it('migrates vault bindings once when session bounds are empty', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
    });
    saveWorkspaceSessionsState(state);

    expect(
      resolveBoundSourceIdsForActiveSession({
        vaultBindingIds: ['src-vault'],
        allSourceIds: ['src-vault', 'src-other'],
      }),
    ).toEqual(['src-vault']);
    expect(
      getActiveWorkspaceSession(loadWorkspaceSessionsState())?.boundSourceIds,
    ).toEqual(['src-vault']);
  });

  it('legacy single session binds all sources once when nothing else is known', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
    });
    saveWorkspaceSessionsState(state);

    expect(
      resolveBoundSourceIdsForActiveSession({
        vaultBindingIds: [],
        allSourceIds: ['src-1', 'src-2'],
      }),
    ).toEqual(['src-1', 'src-2']);
  });

  it('clears selectedSourceId when unbinding that source', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      boundSourceIds: ['src-1'],
      selectedSourceId: 'src-1',
    });
    saveWorkspaceSessionsState(state);
    unbindSourceFromAllSessions('src-1');
    const active = getActiveWorkspaceSession(loadWorkspaceSessionsState());
    expect(active?.boundSourceIds).toEqual([]);
    expect(active?.selectedSourceId).toBeNull();
  });

  it('preserves explicit session bounds across patch', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      boundSourceIds: ['src-1'],
    });
    state = patchWorkspaceSession(state, state.activeSessionId!, {
      selectedFolderPath: 'docs',
    });
    saveWorkspaceSessionsState(state);
    expect(
      resolveBoundSourceIdsForActiveSession({
        vaultBindingIds: ['src-other'],
        allSourceIds: ['src-1', 'src-other'],
      }),
    ).toEqual(['src-1']);
  });
});
