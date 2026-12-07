import { describe, expect, it, vi } from 'vitest';
import type { AssetItem } from '@pixuli/core/types';
import {
  buildBatchSelectionActions,
  buildSingleSelectionActions,
  filterActionsForMobileBar,
} from './selectionActions';

const asset = {
  id: '1',
  name: 'a.jpg',
  type: 'image/jpeg',
  localPath: 'images/a.jpg',
  url: '',
  githubUrl: '',
  size: 1,
  width: 1,
  height: 1,
  uploadTime: '2026-01-01',
  tags: [],
} as AssetItem;

const pdf = {
  ...asset,
  id: '2',
  name: 'doc.pdf',
  type: 'application/pdf',
} as AssetItem;

const markdown = {
  ...asset,
  id: '3',
  name: 'notes.md',
  type: 'text/markdown',
  localPath: 'notes.md',
} as AssetItem;

describe('buildBatchSelectionActions move', () => {
  const t = (key: string) => key;

  it('adds a local-only move action and keeps it on the narrow bar', () => {
    const onBatchMove = vi.fn();
    const actions = buildBatchSelectionActions([asset], t, {
      onBatchMove,
      onBatchDelete: vi.fn(),
    });
    const move = actions.grid.find(action => action.id === 'batch-move');
    expect(move?.title).toBe('image.library.batchMoveHint');
    move?.onClick();
    expect(onBatchMove).toHaveBeenCalled();

    const mobile = filterActionsForMobileBar(actions);
    expect(mobile.grid.map(action => action.id)).toContain('batch-move');
  });

  it('omits move when the handler is absent', () => {
    const actions = buildBatchSelectionActions([asset], t, {
      onBatchDelete: vi.fn(),
    });
    expect(actions.grid.some(action => action.id === 'batch-move')).toBe(false);
  });
});

describe('buildBatchSelectionActions process', () => {
  const t = (key: string) => key;

  it('hides process outside the local library', () => {
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onSendConvert: vi.fn(),
        onBatchDelete: vi.fn(),
      },
      { convertInLibrary: false },
    );
    expect(actions.grid.some(action => action.id === 'convert')).toBe(false);
    expect(actions.grid.some(action => action.id === 'compress')).toBe(false);
  });

  it('shows process for images in the local library', () => {
    const onSendConvert = vi.fn();
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onSendConvert,
        onBatchDelete: vi.fn(),
      },
      { convertInLibrary: true },
    );
    const convert = actions.grid.find(action => action.id === 'convert');
    expect(convert?.disabled).toBe(false);
    convert?.onClick();
    expect(onSendConvert).toHaveBeenCalled();
  });

  it('hides process when the selection has no processable files', () => {
    const actions = buildBatchSelectionActions(
      [pdf],
      t,
      {
        onSendConvert: vi.fn(),
        onBatchDelete: vi.fn(),
      },
      { convertInLibrary: true },
    );
    expect(actions.grid.some(action => action.id === 'convert')).toBe(false);
  });
});

describe('buildBatchSelectionActions copy-link guidance', () => {
  const t = (key: string) => key;

  it('keeps copy clickable when local-only so toast can offer sync', () => {
    const onCopyLinks = vi.fn();
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onCopyLinks,
        onBatchDelete: vi.fn(),
      },
      { hasRemoteConnection: true },
    );
    const copy = actions.grid.find(action => action.id === 'copy-links');
    expect(copy?.disabled).toBeFalsy();
    expect(copy?.title).toBe('image.copyLink.needSync');
    copy?.onClick();
    expect(onCopyLinks).toHaveBeenCalled();
  });

  it('titles needConnection when no remote', () => {
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onCopyLinks: vi.fn(),
        onBatchDelete: vi.fn(),
      },
      { hasRemoteConnection: false },
    );
    const copy = actions.grid.find(action => action.id === 'copy-links');
    expect(copy?.title).toBe('image.copyLink.needConnection');
    expect(copy?.disabled).toBeFalsy();
  });
});

describe('buildSingleSelectionActions process', () => {
  const t = (key: string) => key;

  it('hides process outside the local library', () => {
    const actions = buildSingleSelectionActions(
      asset,
      t,
      {
        onCopy: vi.fn(),
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        convertInLibrary: false,
      },
    );
    expect(actions.grid.some(action => action.id === 'compress')).toBe(false);
    expect(actions.grid.some(action => action.id === 'convert')).toBe(false);
  });

  it('shows process for an image in the local library', () => {
    const onSendConvert = vi.fn();
    const actions = buildSingleSelectionActions(
      asset,
      t,
      {
        onCopy: vi.fn(),
        onSendConvert,
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        convertInLibrary: true,
      },
    );
    const convert = actions.grid.find(action => action.id === 'convert');
    expect(convert?.disabled).toBe(false);
    convert?.onClick();
    expect(onSendConvert).toHaveBeenCalled();
  });

  it('hides process for a pdf', () => {
    const actions = buildSingleSelectionActions(
      pdf,
      t,
      {
        onCopy: vi.fn(),
        onSendConvert: vi.fn(),
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        convertInLibrary: true,
      },
    );
    expect(actions.grid.some(action => action.id === 'convert')).toBe(false);
  });

  it('keeps copy clickable when no public url', () => {
    const onCopy = vi.fn();
    const actions = buildSingleSelectionActions(
      asset,
      t,
      { onCopy, onDelete: vi.fn() },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        canCopy: false,
        copyDisabledTitle: 'image.copyLink.needSync',
      },
    );
    const copy = actions.grid.find(action => action.id === 'copy');
    expect(copy?.disabled).toBeFalsy();
    expect(copy?.title).toBe('image.copyLink.needSync');
    copy?.onClick();
    expect(onCopy).toHaveBeenCalled();
  });

  it('puts preview first when onPreview is provided', () => {
    const onPreview = vi.fn();
    const actions = buildSingleSelectionActions(
      asset,
      t,
      { onPreview, onCopy: vi.fn(), onDelete: vi.fn() },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
      },
    );
    expect(actions.grid[0]?.id).toBe('preview');
    actions.grid[0]?.onClick();
    expect(onPreview).toHaveBeenCalled();
  });

  it('shows content editor for markdown in the local library', () => {
    const onEditContent = vi.fn();
    const actions = buildSingleSelectionActions(
      markdown,
      t,
      {
        onCopy: vi.fn(),
        onEditContent,
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        editContentInLibrary: true,
      },
    );
    const editContent = actions.grid.find(
      action => action.id === 'edit-content',
    );
    expect(editContent).toBeTruthy();
    editContent?.onClick();
    expect(onEditContent).toHaveBeenCalled();
  });

  it('hides content editor outside the local library', () => {
    const actions = buildSingleSelectionActions(
      markdown,
      t,
      {
        onCopy: vi.fn(),
        onEditContent: vi.fn(),
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        editContentInLibrary: false,
      },
    );
    expect(actions.grid.some(action => action.id === 'edit-content')).toBe(
      false,
    );
  });
});
