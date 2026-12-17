import { describe, expect, it } from 'vitest';
import {
  dirtyFoldersFromStatus,
  isFolderPendingUpdate,
  normalizeFolderSyncKey,
} from '../folderSyncUi';
import type { SyncStatusSummary } from '@pixuli/core/vault';

describe('folderSyncUi', () => {
  it('normalizes folder sync keys', () => {
    expect(normalizeFolderSyncKey('/images/')).toBe('images');
    expect(normalizeFolderSyncKey('')).toBe('');
    expect(normalizeFolderSyncKey(null)).toBe('');
    expect(normalizeFolderSyncKey('notes/work')).toBe('notes/work');
  });

  it('detects pending update folders', () => {
    const dirty = ['', 'images', 'notes/work'];
    expect(isFolderPendingUpdate(dirty, '')).toBe(true);
    expect(isFolderPendingUpdate(dirty, '/images/')).toBe(true);
    expect(isFolderPendingUpdate(dirty, 'notes/work')).toBe(true);
    expect(isFolderPendingUpdate(dirty, 'other')).toBe(false);
  });

  it('reads dirtyFolders for one binding or unions all', () => {
    const status: SyncStatusSummary = {
      lastSyncAt: null,
      pendingPush: 0,
      conflicts: 0,
      bindings: {
        a: {
          cursor: null,
          lastSyncAt: null,
          pendingPush: 0,
          treeRevision: null,
          dirtyFolders: ['images', 'notes'],
        },
        b: {
          cursor: null,
          lastSyncAt: null,
          pendingPush: 0,
          treeRevision: null,
          dirtyFolders: ['notes', 'docs'],
        },
      },
    };
    expect(dirtyFoldersFromStatus(status, 'a')).toEqual(['images', 'notes']);
    expect(dirtyFoldersFromStatus(status, 'missing')).toEqual([]);
    expect(dirtyFoldersFromStatus(status, undefined)).toEqual([
      'docs',
      'images',
      'notes',
    ]);
  });
});
