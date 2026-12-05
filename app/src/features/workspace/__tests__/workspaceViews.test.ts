import { describe, expect, it } from 'vitest';
import {
  addWorkspaceView,
  createEmptyWorkspaceViewsState,
  createWorkspaceViewTab,
  ensureWorkspaceViewsBucket,
  getActiveWorkspaceView,
  parseWorkspaceViewsState,
  patchWorkspaceView,
  removeWorkspaceView,
  setActiveWorkspaceView,
} from '../workspaceViews';

describe('workspaceViews', () => {
  it('seeds a root view for a new workspace bucket', () => {
    const { state, bucket } = ensureWorkspaceViewsBucket(
      createEmptyWorkspaceViewsState(),
      'ws-1',
      { selectedFolderPath: 'docs', rootLabel: 'Photos' },
    );
    expect(Object.keys(state.byWorkspaceId)).toEqual(['ws-1']);
    expect(bucket.views).toHaveLength(1);
    expect(bucket.views[0].selectedFolderPath).toBe('docs');
    expect(bucket.views[0].title).toBe('docs');
    expect(getActiveWorkspaceView(bucket)?.id).toBe(bucket.activeViewId);
  });

  it('adds a new view without removing existing ones', () => {
    let bucket = {
      activeViewId: 'a',
      views: [
        createWorkspaceViewTab({
          id: 'a',
          selectedFolderPath: '',
          rootLabel: 'Root',
        }),
      ],
    };
    bucket = addWorkspaceView(bucket, {
      selectedFolderPath: '',
      rootLabel: 'Root',
    });
    expect(bucket.views).toHaveLength(2);
    expect(bucket.activeViewId).toBe(bucket.views[1].id);
    expect(bucket.views[1].title).toBe('Root');
  });

  it('keeps at least one view when closing', () => {
    const only = createWorkspaceViewTab({ id: 'only', rootLabel: '/' });
    const bucket = removeWorkspaceView(
      { activeViewId: only.id, views: [only] },
      only.id,
    );
    expect(bucket.views).toHaveLength(1);
  });

  it('switches active view and patches folder path title', () => {
    const a = createWorkspaceViewTab({
      id: 'a',
      selectedFolderPath: '',
      rootLabel: 'Lib',
    });
    const b = createWorkspaceViewTab({
      id: 'b',
      selectedFolderPath: 'albums/trip',
      rootLabel: 'Lib',
    });
    let bucket = { activeViewId: 'a', views: [a, b] };
    bucket = setActiveWorkspaceView(bucket, 'b');
    expect(getActiveWorkspaceView(bucket)?.id).toBe('b');
    bucket = patchWorkspaceView(
      bucket,
      'b',
      { selectedFolderPath: 'albums' },
      'Lib',
    );
    expect(getActiveWorkspaceView(bucket)?.title).toBe('albums');
  });

  it('parses persisted views and drops broken active ids', () => {
    const parsed = parseWorkspaceViewsState({
      version: 1,
      byWorkspaceId: {
        'ws-1': {
          activeViewId: 'gone',
          views: [
            {
              id: 'v1',
              title: 'Root',
              selectedFolderPath: '',
              createdAt: 1,
              updatedAt: 2,
            },
          ],
        },
      },
    });
    expect(parsed?.byWorkspaceId['ws-1'].activeViewId).toBe('v1');
  });
});
