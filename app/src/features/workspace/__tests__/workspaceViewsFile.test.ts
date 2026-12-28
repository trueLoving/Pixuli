import { beforeEach, describe, expect, it, vi } from 'vitest';
import { stringifyWorkspaceViewsFile } from '../workspaceViewsFile';

vi.mock('@/platforms/platform', () => ({
  getPlatform: () => 'web' as const,
}));

const view = {
  id: 'view-1',
  title: '库根',
  selectedFolderPath: '',
  createdAt: 1,
  updatedAt: 1,
};

describe('workspace views file persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('migrates legacy views into the file', async () => {
    localStorage.setItem(
      'pixuli.workspace-views.v1',
      JSON.stringify({
        version: 1,
        byWorkspaceId: {
          'ws-1': { activeViewId: 'view-1', views: [view] },
        },
      }),
    );
    const persist = await import('../workspaceViewPersist');
    const io = await import('../workspaceViewsIo');
    await persist.hydrateWorkspaceViews();

    expect(
      persist.loadWorkspaceViewsState().byWorkspaceId['ws-1']?.views[0]?.id,
    ).toBe('view-1');
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_VIEWS_FILE_KEY) ?? '{}',
    );
    expect(stored.kind).toBe('pixuli-workspace-views');
    expect(stored.byWorkspaceId['ws-1'].views).toHaveLength(1);
  });

  it('prefers an existing file, including an empty list', async () => {
    localStorage.setItem(
      'pixuli.workspace-views.v1',
      JSON.stringify({
        version: 1,
        byWorkspaceId: {
          'ws-1': { activeViewId: 'view-1', views: [view] },
        },
      }),
    );
    const io = await import('../workspaceViewsIo');
    localStorage.setItem(
      io.WEB_WORKSPACE_VIEWS_FILE_KEY,
      stringifyWorkspaceViewsFile({
        version: 1,
        byWorkspaceId: {},
      }),
    );
    const persist = await import('../workspaceViewPersist');
    await persist.hydrateWorkspaceViews();
    expect(persist.loadWorkspaceViewsState().byWorkspaceId).toEqual({});
  });

  it('writes later view changes to the file', async () => {
    const persist = await import('../workspaceViewPersist');
    const io = await import('../workspaceViewsIo');
    const persistence = await import('../workspaceViewsPersistence');
    await persist.hydrateWorkspaceViews();
    persist.saveWorkspaceViewsState({
      version: 1,
      byWorkspaceId: {
        'ws-2': { activeViewId: 'view-1', views: [view] },
      },
    });
    await persistence.whenWorkspaceViewsPersisted();

    expect(localStorage.getItem('pixuli.workspace-views.v1')).toBeNull();
    const stored = JSON.parse(
      localStorage.getItem(io.WEB_WORKSPACE_VIEWS_FILE_KEY) ?? '{}',
    );
    expect(stored.byWorkspaceId['ws-2'].activeViewId).toBe('view-1');
  });

  it('does not overwrite an unreadable file', async () => {
    localStorage.setItem(
      'pixuli.workspace-views.v1',
      JSON.stringify({
        version: 1,
        byWorkspaceId: {
          'ws-1': { activeViewId: 'view-1', views: [view] },
        },
      }),
    );
    const io = await import('../workspaceViewsIo');
    localStorage.setItem(io.WEB_WORKSPACE_VIEWS_FILE_KEY, '{broken');
    const persist = await import('../workspaceViewPersist');
    const persistence = await import('../workspaceViewsPersistence');
    await persist.hydrateWorkspaceViews();
    persist.saveWorkspaceViewsState({
      version: 1,
      byWorkspaceId: {
        'ws-2': { activeViewId: 'view-1', views: [view] },
      },
    });
    await persistence.whenWorkspaceViewsPersisted();
    expect(localStorage.getItem(io.WEB_WORKSPACE_VIEWS_FILE_KEY)).toBe(
      '{broken',
    );
    expect(
      JSON.parse(localStorage.getItem('pixuli.workspace-views.v1') ?? '{}')
        .byWorkspaceId['ws-2'],
    ).toBeTruthy();
  });
});
