import { describe, expect, it } from 'vitest';
import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
  createWorkspaceSessionRecord,
  migrateLegacyWorkspaceToSessions,
  parseWorkspaceSessionsState,
  removeWorkspaceSession,
  setActiveWorkspaceSession,
  workspaceSessionToLegacyPersist,
} from '../index';

describe('workspace-session', () => {
  it('creates a session with defaults', () => {
    const record = createWorkspaceSessionRecord({
      rootPath: '/Users/me/Photos',
      workspaceId: 'ws-1',
      folderLabel: 'Photos',
    });
    expect(record.title).toBe('Photos');
    expect(record.selectedFolderPath).toBe('');
    expect(record.selectedSourceId).toBeNull();
    expect(record.boundSourceIds).toEqual([]);
    expect(record.sceneProfileId).toBeNull();
    expect(record.id.length).toBeGreaterThan(4);
  });

  it('activates by rootPath upserting the same session', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      folderLabel: 'A',
      boundSourceIds: ['src-a'],
    });
    const id = state.activeSessionId;
    expect(id).toBeTruthy();
    expect(state.sessions).toHaveLength(1);

    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      folderLabel: 'A-renamed',
      absolutePath: '/abs/a',
    });
    expect(state.sessions).toHaveLength(1);
    expect(state.activeSessionId).toBe(id);
    expect(state.sessions[0].folderLabel).toBe('A-renamed');
    expect(state.sessions[0].absolutePath).toBe('/abs/a');
    expect(state.sessions[0].boundSourceIds).toEqual(['src-a']);
  });

  it('new root starts with empty boundSourceIds while keeping prior sessions', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
      boundSourceIds: ['src-a'],
    });
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/b',
      workspaceId: '2',
    });
    expect(state.sessions).toHaveLength(2);
    expect(
      state.sessions.find(session => session.rootPath === '/a')?.boundSourceIds,
    ).toEqual(['src-a']);
    expect(
      state.sessions.find(session => session.rootPath === '/b')?.boundSourceIds,
    ).toEqual([]);
  });

  it('remove active session falls back to most recently updated', () => {
    let state = createEmptyWorkspaceSessionsState();
    const a = createWorkspaceSessionRecord({
      id: 'a',
      rootPath: '/a',
      workspaceId: '1',
      updatedAt: 10,
    });
    const b = createWorkspaceSessionRecord({
      id: 'b',
      rootPath: '/b',
      workspaceId: '2',
      updatedAt: 20,
    });
    state = {
      ...state,
      sessions: [a, b],
      activeSessionId: 'a',
    };
    state = removeWorkspaceSession(state, 'a');
    expect(state.activeSessionId).toBe('b');
    expect(state.sessions.map(s => s.id)).toEqual(['b']);
  });

  it('setActive rejects unknown id', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
    });
    const before = state.activeSessionId;
    state = setActiveWorkspaceSession(state, 'missing');
    expect(state.activeSessionId).toBe(before);
  });

  it('migrates legacy v1 when sessions empty', () => {
    const state = migrateLegacyWorkspaceToSessions(null, {
      rootPath: '/legacy',
      workspaceId: 'wid',
      folderLabel: 'Legacy',
    });
    expect(state.sessions).toHaveLength(1);
    expect(state.sessions[0].rootPath).toBe('/legacy');
    expect(state.activeSessionId).toBe(state.sessions[0].id);
    expect(workspaceSessionToLegacyPersist(state)?.rootPath).toBe('/legacy');
  });

  it('does not overwrite existing sessions when migrating', () => {
    const existing = activateWorkspaceSessionForRoot(
      createEmptyWorkspaceSessionsState(),
      { rootPath: '/keep', workspaceId: 'k' },
    );
    const next = migrateLegacyWorkspaceToSessions(existing, {
      rootPath: '/legacy',
      workspaceId: 'wid',
    });
    expect(next.sessions).toHaveLength(1);
    expect(next.sessions[0].rootPath).toBe('/keep');
  });

  it('parses persisted envelope and drops broken active id', () => {
    const parsed = parseWorkspaceSessionsState({
      version: 1,
      activeSessionId: 'gone',
      sessions: [
        {
          id: 'ok',
          title: 'T',
          rootPath: '/t',
          workspaceId: 'w',
          selectedFolderPath: 'docs',
          selectedSourceId: null,
          boundSourceIds: ['src-1'],
          sceneProfileId: null,
          createdAt: 1,
          updatedAt: 2,
        },
      ],
    });
    expect(parsed?.activeSessionId).toBeNull();
    expect(parsed?.sessions[0].selectedFolderPath).toBe('docs');
    expect(parsed?.sessions[0].boundSourceIds).toEqual(['src-1']);
  });
});
