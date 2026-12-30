import { describe, expect, it } from 'vitest';
import {
  buildSyncTreeFromPaths,
  collectAllowedFolderKeys,
  createEmptySyncTree,
  folderKeyAndAncestors,
  folderKeyFromFilePath,
  listDirtyFolderKeys,
  listRemovedFolderKeys,
  normalizeFolderKey,
  parseSyncTree,
  removeFoldersFromTree,
  touchFolderInTree,
} from '../syncTree';

describe('syncTree', () => {
  it('lists only previously synced folders that no longer exist locally', () => {
    const allowed = collectAllowedFolderKeys(['docs'], ['images/trip/a.jpg']);
    expect([...allowed].sort()).toEqual(['', 'docs', 'images', 'images/trip']);
    expect(
      listRemovedFolderKeys(['', 'docs', 'images', 'old', 'old/sub'], allowed),
    ).toEqual(['old', 'old/sub']);
  });

  it('removeFoldersFromTree drops keys and bumps the root revision', () => {
    const tree = buildSyncTreeFromPaths(['old/a.jpg', 'keep/b.jpg'], [], 't1');
    const { tree: next, removed } = removeFoldersFromTree(
      tree,
      ['old', 'missing'],
      't2',
    );
    expect(removed).toEqual(['old']);
    expect(Object.keys(next.folders).sort()).toEqual(['', 'keep']);
    expect(next.revision).toBe('t2');
    expect(next.folders[''].revision).toBe('t2');
    expect(next.folders.keep.revision).toBe('t1');

    const untouched = removeFoldersFromTree(tree, ['missing'], 't3');
    expect(untouched.tree).toBe(tree);
  });

  it('normalizes folder keys and derives parent from file path', () => {
    expect(normalizeFolderKey('/images/trip/')).toBe('images/trip');
    expect(folderKeyFromFilePath('a.jpg')).toBe('');
    expect(folderKeyFromFilePath('images/a.jpg')).toBe('images');
    expect(folderKeyFromFilePath('images/trip/a.jpg')).toBe('images/trip');
  });

  it('parses sync-tree and rejects invalid version', () => {
    const tree = createEmptySyncTree('2026-01-01T00:00:00.000Z');
    expect(parseSyncTree(tree)?.revision).toBe(tree.revision);
    expect(
      parseSyncTree({ version: 2, revision: 'x', updatedAt: 'x', folders: {} }),
    ).toBeNull();
  });

  it('builds tree from paths and marks dirty folders by revision', () => {
    const remote = buildSyncTreeFromPaths(
      ['root.jpg', 'images/a.jpg', 'images/trip/b.jpg'],
      ['images', 'images/trip'],
      'rev-remote',
    );
    expect(Object.keys(remote.folders).sort()).toEqual([
      '',
      'images',
      'images/trip',
    ]);

    const dirty = listDirtyFolderKeys(remote, {}, null);
    expect(dirty).toEqual(['', 'images', 'images/trip']);

    const clean = listDirtyFolderKeys(
      remote,
      {
        '': { revision: 'rev-remote' },
        images: { revision: 'rev-remote' },
        'images/trip': { revision: 'rev-remote' },
      },
      'rev-remote',
    );
    expect(clean).toEqual([]);

    const forced = listDirtyFolderKeys(
      remote,
      {
        '': { revision: 'rev-remote' },
        images: { revision: 'rev-remote', dirty: true },
        'images/trip': { revision: 'rev-remote' },
      },
      'rev-remote',
    );
    expect(forced).toEqual(['images']);
  });

  it('includes ancestor folders when a file only lives in a nested folder', () => {
    const remote = buildSyncTreeFromPaths(
      ['images/trip/a.jpg'],
      [],
      'rev-nested',
    );
    expect(Object.keys(remote.folders).sort()).toEqual([
      '',
      'images',
      'images/trip',
    ]);
  });

  it('marks a previously synced folder dirty after it disappears remotely', () => {
    const remote = buildSyncTreeFromPaths(['keep/b.jpg'], [], 'rev-after');
    const dirty = listDirtyFolderKeys(
      remote,
      {
        '': { revision: 'rev-before' },
        keep: { revision: 'rev-before' },
        gone: { revision: 'rev-before' },
      },
      'rev-before',
    );
    expect(dirty).toContain('gone');
  });

  it('marks a missing ancestor dirty so the parent layer can be listed', () => {
    const remote = buildSyncTreeFromPaths(
      ['images/trip/a.jpg'],
      [],
      'rev-nested',
    );
    delete remote.folders.images;
    const dirty = listDirtyFolderKeys(
      remote,
      {
        '': { revision: 'rev-nested' },
        'images/trip': { revision: 'rev-nested' },
      },
      'rev-nested',
    );
    expect(dirty).toEqual(['images']);
  });

  it('touchFolderInTree bumps the folder and its ancestors', () => {
    const base = createEmptySyncTree('t0');
    const next = touchFolderInTree(base, 'images/trip', 't1');
    expect(next.revision).toBe('t1');
    expect(next.folders['images/trip']?.revision).toBe('t1');
    expect(next.folders.images?.revision).toBe('t1');
    expect(next.folders['']?.revision).toBe('t1');
  });
});
