import { describe, expect, it } from 'vitest';
import { createEmptyPluginAppApi } from '@pixuli/core/plugin-runtime';
import type { LocalAssetIndexEntry, LocalVault } from '@pixuli/core/vault';
import {
  classifyImageHostLink,
  collectImageHostCopyText,
  isImageHostEntry,
  loadImageHostItems,
  resolveImageHostCopyFailure,
  toMarkdownImage,
} from '../imageHostItems';

function entry(
  partial: Partial<LocalAssetIndexEntry> &
    Pick<LocalAssetIndexEntry, 'relativePath' | 'name' | 'mimeType'>,
): LocalAssetIndexEntry {
  return {
    id: partial.relativePath,
    size: 10,
    width: 1,
    height: 1,
    tags: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('imageHostItems', () => {
  it('detects image entries by mime or raster path', () => {
    expect(
      isImageHostEntry({
        mimeType: 'image/png',
        relativePath: 'a.png',
      }),
    ).toBe(true);
    expect(
      isImageHostEntry({
        mimeType: 'application/octet-stream',
        relativePath: 'photo.JPG',
      }),
    ).toBe(true);
    expect(
      isImageHostEntry({
        mimeType: 'application/pdf',
        relativePath: 'doc.pdf',
      }),
    ).toBe(false);
    expect(
      isImageHostEntry({
        mimeType: 'image/png',
        relativePath: 'gone.png',
        deletedAt: '2026-01-02T00:00:00.000Z',
      }),
    ).toBe(false);
  });

  it('returns no items when the workspace is inactive', async () => {
    const loaded = await loadImageHostItems(createEmptyPluginAppApi('web'));
    expect(loaded).toEqual([]);
  });

  it('classifies copy-link three states', () => {
    expect(
      classifyImageHostLink({
        connected: true,
        synced: true,
        publicUrl: 'https://example.test/a.png',
      }),
    ).toBe('ready');
    expect(
      classifyImageHostLink({
        connected: false,
        synced: false,
        publicUrl: null,
      }),
    ).toBe('need-connection');
    expect(
      classifyImageHostLink({
        connected: true,
        synced: false,
        publicUrl: null,
      }),
    ).toBe('need-sync');
    expect(
      classifyImageHostLink({
        connected: true,
        synced: true,
        publicUrl: null,
      }),
    ).toBe('unavailable');
  });

  it('loads only images and resolves synced public URLs', async () => {
    const items = [
      entry({
        relativePath: 'shots/a.png',
        name: 'a.png',
        mimeType: 'image/png',
        remotePath: 'shots/a.png',
        syncState: 'synced',
      }),
      entry({
        relativePath: 'shots/b.png',
        name: 'b.png',
        mimeType: 'image/png',
        syncState: 'local-only',
      }),
      entry({
        relativePath: 'notes.md',
        name: 'notes.md',
        mimeType: 'text/markdown',
        syncState: 'synced',
        remotePath: 'notes.md',
      }),
    ];
    const app = {
      ...createEmptyPluginAppApi('web'),
      getWorkspaceSnapshot: () => ({
        localFolders: [],
        selectedFolderPath: null,
        workspaceLocalActive: true,
        workspaceRootPath: '/ws',
      }),
      getRemoteLinkSnapshot: () => ({
        connected: true,
        privateRepo: false,
      }),
      getVault: () =>
        ({
          list: async () => items,
        }) as unknown as LocalVault,
      resolvePublicUrl: async (path: string) =>
        path === 'shots/a.png' ? 'https://example.test/a.png' : null,
    };

    const loaded = await loadImageHostItems(app);
    expect(loaded).toHaveLength(2);
    expect(loaded[0]?.linkState).toBe('ready');
    expect(loaded[0]?.publicUrl).toBe('https://example.test/a.png');
    expect(loaded[1]?.linkState).toBe('need-sync');
    expect(collectImageHostCopyText(loaded, 'markdown')).toEqual([
      '![a.png](https://example.test/a.png)',
    ]);
    expect(collectImageHostCopyText(loaded, 'url')).toEqual([
      'https://example.test/a.png',
    ]);
  });

  it('marks unsynced images as needing a connection when none exists', async () => {
    const app = {
      ...createEmptyPluginAppApi('web'),
      getWorkspaceSnapshot: () => ({
        localFolders: [],
        selectedFolderPath: null,
        workspaceLocalActive: true,
        workspaceRootPath: '/ws',
      }),
      getRemoteLinkSnapshot: () => ({
        connected: false,
        privateRepo: false,
      }),
      getVault: () =>
        ({
          list: async () => [
            entry({
              relativePath: 'a.png',
              name: 'a.png',
              mimeType: 'image/png',
              syncState: 'local-only',
            }),
          ],
        }) as unknown as LocalVault,
    };

    const loaded = await loadImageHostItems(app);
    expect(loaded[0]?.linkState).toBe('need-connection');
  });

  it('formats markdown and batch copy failures', () => {
    expect(toMarkdownImage('a]b.png', 'https://x/a.png')).toBe(
      '![ab.png](https://x/a.png)',
    );
    expect(
      resolveImageHostCopyFailure([], { connected: true, privateRepo: false }),
    ).toBe('need-select');
    expect(
      resolveImageHostCopyFailure(
        [
          {
            relativePath: 'a.png',
            name: 'a.png',
            mimeType: 'image/png',
            publicUrl: null,
            linkState: 'need-sync',
          },
        ],
        { connected: true, privateRepo: false },
      ),
    ).toBe('need-sync');
    expect(
      resolveImageHostCopyFailure(
        [
          {
            relativePath: 'a.png',
            name: 'a.png',
            mimeType: 'image/png',
            publicUrl: null,
            linkState: 'need-connection',
          },
        ],
        { connected: false, privateRepo: false },
      ),
    ).toBe('need-connection');
  });
});
