import { describe, expect, it } from 'vitest';
import {
  buildWorkspaceSessionsFile,
  parseWorkspaceSessionsFileText,
  stringifyWorkspaceSessionsFile,
} from '../file';
import type { WorkspaceSessionsState } from '../types';

const state: WorkspaceSessionsState = {
  version: 1,
  activeSessionId: 'sess_1',
  sessions: [
    {
      id: 'sess_1',
      title: '旅行素材',
      rootPath: '/libs/travel',
      workspaceId: 'wid',
      selectedFolderPath: 'images',
      selectedSourceId: 'src_1',
      boundSourceIds: ['src_1'],
      sceneProfileId: null,
      createdAt: 1,
      updatedAt: 2,
    },
  ],
};

describe('workspace sessions file', () => {
  it('writes kind and schemaVersion and reads them back', () => {
    const text = stringifyWorkspaceSessionsFile(state);
    expect(JSON.parse(text)).toMatchObject({
      kind: 'pixuli-workspace-sessions',
      schemaVersion: 1,
      activeSessionId: 'sess_1',
    });
    expect(buildWorkspaceSessionsFile(state).sessions).toHaveLength(1);
    expect(parseWorkspaceSessionsFileText(text)).toEqual(state);
  });

  it('accepts the previous localStorage shape with version', () => {
    expect(parseWorkspaceSessionsFileText(JSON.stringify(state))).toEqual(
      state,
    );
  });

  it('keeps an empty session list', () => {
    const parsed = parseWorkspaceSessionsFileText(
      JSON.stringify({
        kind: 'pixuli-workspace-sessions',
        schemaVersion: 1,
        activeSessionId: null,
        sessions: [],
      }),
    );
    expect(parsed?.sessions).toEqual([]);
  });

  it('rejects invalid content', () => {
    expect(parseWorkspaceSessionsFileText('{')).toBeNull();
    expect(
      parseWorkspaceSessionsFileText(
        JSON.stringify({ kind: 'other', schemaVersion: 1, sessions: [] }),
      ),
    ).toBeNull();
  });
});
