import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activateWorkspaceSessionForRoot,
  createEmptyWorkspaceSessionsState,
} from '@pixuli/core/workspace-session';
import { saveWorkspaceSessionsState } from '../workspacePersist';
import { useWorkspaceSwitcherStore } from '../workspaceSwitcherStore';

vi.mock('../workspaceSessionStore', () => ({
  useWorkspaceSessionStore: {
    getState: () => ({
      switchTo: vi.fn(async () => true),
    }),
  },
}));

vi.mock('@/features/library/assetStore', () => ({
  useAssetStore: {
    getState: () => ({
      loadAssets: vi.fn(async () => undefined),
    }),
  },
}));

describe('workspaceSwitcherStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useWorkspaceSwitcherStore.setState({
      open: false,
      highlightIndex: 0,
      sessionIds: [],
    });
  });

  it('does not open with fewer than two sessions', () => {
    let state = createEmptyWorkspaceSessionsState();
    state = activateWorkspaceSessionForRoot(state, {
      rootPath: '/a',
      workspaceId: '1',
    });
    saveWorkspaceSessionsState(state);
    expect(useWorkspaceSwitcherStore.getState().openSwitcher()).toBe(false);
    expect(useWorkspaceSwitcherStore.getState().open).toBe(false);
  });

  it('opens on the active workspace and moves with arrows', () => {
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

    expect(useWorkspaceSwitcherStore.getState().openSwitcher()).toBe(true);
    const opened = useWorkspaceSwitcherStore.getState();
    expect(opened.open).toBe(true);
    expect(opened.sessionIds).toHaveLength(2);
    const activeId = state.activeSessionId;
    expect(opened.sessionIds[opened.highlightIndex]).toBe(activeId);

    opened.moveHighlight(1);
    const moved = useWorkspaceSwitcherStore.getState();
    expect(moved.sessionIds[moved.highlightIndex]).not.toBe(activeId);

    // 再次打开不重置（已打开）
    expect(useWorkspaceSwitcherStore.getState().openSwitcher()).toBe(true);
    expect(useWorkspaceSwitcherStore.getState().highlightIndex).toBe(
      moved.highlightIndex,
    );
  });
});
