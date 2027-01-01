import { describe, expect, it, vi } from 'vitest';
import type { AssetItem } from '@pixuli/core/types';
import { uiRegistry } from '@/plugins/uiRegistry';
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

  it('hides kind actions outside the local library', () => {
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onKindAction: vi.fn(),
        onBatchDelete: vi.fn(),
      },
      { kindActionInLibrary: false },
    );
    expect(
      actions.grid.some(action => action.id.startsWith('kind-action:')),
    ).toBe(false);
  });

  it('shows process kind action for images in the local library', () => {
    const onKindAction = vi.fn();
    const actions = buildBatchSelectionActions(
      [asset],
      t,
      {
        onKindAction,
        onBatchDelete: vi.fn(),
      },
      { kindActionInLibrary: true },
    );
    const process = actions.grid.find(
      action => action.id === 'kind-action:kind.image.process',
    );
    expect(process).toBeTruthy();
    process?.onClick();
    expect(onKindAction).toHaveBeenCalledWith('kind.image.process');
  });

  it('hides kind actions when the selection has no matching files', () => {
    const actions = buildBatchSelectionActions(
      [pdf],
      t,
      {
        onKindAction: vi.fn(),
        onBatchDelete: vi.fn(),
      },
      { kindActionInLibrary: true },
    );
    expect(
      actions.grid.some(action => action.id.startsWith('kind-action:')),
    ).toBe(false);
  });
});

describe('buildBatchSelectionActions copy-link', () => {
  const t = (key: string) => key;

  it('does not offer copy-link in the library', () => {
    const actions = buildBatchSelectionActions([asset], t, {
      onBatchDelete: vi.fn(),
    });
    expect(actions.grid.some(action => action.id === 'copy-links')).toBe(false);
  });
});

describe('buildSingleSelectionActions kind actions', () => {
  const t = (key: string) => key;

  it('hides kind actions outside the local library', () => {
    const actions = buildSingleSelectionActions(
      asset,
      t,
      {
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        kindActionInLibrary: false,
      },
    );
    expect(
      actions.grid.some(action => action.id.startsWith('kind-action:')),
    ).toBe(false);
  });

  it('shows process kind action for an image', () => {
    const onKindAction = vi.fn();
    const actions = buildSingleSelectionActions(
      asset,
      t,
      {
        onKindAction,
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        kindActionInLibrary: true,
      },
    );
    const process = actions.grid.find(
      action => action.id === 'kind-action:kind.image.process',
    );
    expect(process).toBeTruthy();
    process?.onClick();
    expect(onKindAction).toHaveBeenCalledWith('kind.image.process');
  });

  it('hides kind actions for a pdf', () => {
    const actions = buildSingleSelectionActions(
      pdf,
      t,
      {
        onKindAction: vi.fn(),
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        kindActionInLibrary: true,
      },
    );
    expect(
      actions.grid.some(action => action.id.startsWith('kind-action:')),
    ).toBe(false);
  });

  it('does not offer copy-link in the library', () => {
    const actions = buildSingleSelectionActions(
      asset,
      t,
      { onDelete: vi.fn() },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
      },
    );
    expect(actions.grid.some(action => action.id === 'copy')).toBe(false);
  });

  it('does not offer the AI placeholder in the library', () => {
    const actions = buildSingleSelectionActions(
      asset,
      t,
      { onDelete: vi.fn() },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
      },
    );
    expect(actions.grid.some(action => action.id === 'ai')).toBe(false);
  });

  it('puts preview first when onPreview is provided', () => {
    const onPreview = vi.fn();
    const actions = buildSingleSelectionActions(
      asset,
      t,
      { onPreview, onDelete: vi.fn() },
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

  it('shows markdown editor action from plugin contribution', () => {
    const onKindAction = vi.fn();
    const actions = buildSingleSelectionActions(
      markdown,
      t,
      {
        onKindAction,
        onDelete: vi.fn(),
      },
      {
        canEdit: false,
        canShare: false,
        canDelete: true,
        kindActionInLibrary: true,
      },
    );
    const editContent = actions.grid.find(
      action => action.id === 'kind-action:kind.markdown.edit',
    );
    expect(editContent).toBeTruthy();
    editContent?.onClick();
    expect(onKindAction).toHaveBeenCalledWith('kind.markdown.edit');
  });

  it('renders every contributed action instead of a fixed app slot', () => {
    uiRegistry.registerKindAction({
      id: 'test.extra',
      match: input => /\.md$/i.test(input.name ?? ''),
      labelKey: 'test.extra',
      selection: 'single',
      panel: 'editor',
      component: () => null,
      order: 20,
    });
    try {
      const actions = buildSingleSelectionActions(
        markdown,
        t,
        {
          onKindAction: vi.fn(),
          onDelete: vi.fn(),
        },
        {
          canEdit: false,
          canShare: false,
          canDelete: true,
          kindActionInLibrary: true,
        },
      );
      const kindIds = actions.grid
        .filter(action => action.id.startsWith('kind-action:'))
        .map(action => action.id);
      expect(kindIds).toContain('kind-action:kind.markdown.edit');
      expect(kindIds).toContain('kind-action:test.extra');
    } finally {
      uiRegistry.unregisterKindAction('test.extra');
    }
  });
});
