import { describe, expect, it } from 'vitest';
import { isFolderPendingUpdate, normalizeFolderSyncKey } from '../folderSyncUi';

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
});
