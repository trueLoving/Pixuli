import { afterEach, describe, expect, it } from 'vitest';
import {
  hasKindEditor,
  hasKindProcess,
  listKindActionsForAsset,
  resolveKindEditor,
} from '../kindActionResolve';
import { uiRegistry } from '../uiRegistry';

describe('kindActionResolve', () => {
  afterEach(() => {
    uiRegistry.unregisterKindAction('test.editor');
    uiRegistry.unregisterKindAction('test.process');
    uiRegistry.unregisterKindAction('test.extra');
  });

  it('reports editor presence from kind.action contributions', () => {
    expect(hasKindEditor({ name: 'a.md', type: 'text/markdown' })).toBe(true);
    expect(resolveKindEditor({ name: 'a.md', type: 'text/markdown' })?.id).toBe(
      'kind.markdown.edit',
    );

    uiRegistry.registerKindAction({
      id: 'test.editor',
      order: 100,
      match: input =>
        input.kind === 'markdown' || /\.md$/i.test(input.name ?? ''),
      labelKey: 'test.editor',
      panel: 'editor',
      component: () => null,
    });

    expect(resolveKindEditor({ name: 'a.md', type: '' })?.id).toBe(
      'test.editor',
    );
    expect(hasKindProcess({ name: 'a.md', type: 'text/markdown' })).toBe(false);
  });

  it('reports process presence from kind.action contributions', () => {
    uiRegistry.registerKindAction({
      id: 'test.process',
      match: input =>
        input.kind === 'image' || /\.jpg$/i.test(input.name ?? ''),
      labelKey: 'test.process',
      panel: 'process',
      component: () => null,
    });
    expect(hasKindProcess({ name: 'a.jpg', type: 'image/jpeg' })).toBe(true);
  });

  it('lists all matching kind actions without mutual exclusion', () => {
    uiRegistry.registerKindAction({
      id: 'test.extra',
      match: input => /\.md$/i.test(input.name ?? ''),
      labelKey: 'extra',
      selection: 'single',
      panel: 'process',
      component: () => null,
      order: 50,
    });

    const actions = listKindActionsForAsset({
      name: 'notes.md',
      type: 'text/markdown',
    });
    const ids = actions.map(action => action.id);
    expect(ids).toContain('kind.markdown.edit');
    expect(ids).toContain('test.extra');
  });

  it('exposes builtin image process action', () => {
    const actions = listKindActionsForAsset({
      name: 'a.jpg',
      type: 'image/jpeg',
    });
    expect(actions.some(action => action.id === 'kind.image.process')).toBe(
      true,
    );
    expect(
      actions.find(action => action.id === 'kind.image.process')?.panel,
    ).toBe('process');
  });
});
