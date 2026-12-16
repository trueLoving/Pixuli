import { describe, expect, it } from 'vitest';
import { DefaultUiContributionRegistry } from '../uiRegistry';

describe('UiContributionRegistry', () => {
  it('resolves preview by match and priority', () => {
    const reg = new DefaultUiContributionRegistry();
    reg.registerPreview({
      id: 'low',
      priority: 1,
      match: input => input.kind === 'pdf',
      component: () => null,
    });
    reg.registerPreview({
      id: 'high',
      priority: 10,
      match: input => input.kind === 'pdf',
      component: () => null,
    });
    expect(reg.resolvePreview({ name: 'a.pdf', kind: 'pdf' })?.id).toBe('high');
  });

  it('resolves connection fields and icons by pluginId', () => {
    const reg = new DefaultUiContributionRegistry();
    reg.registerConnectionFields({
      pluginId: 'github',
      component: () => null,
    });
    reg.registerSourceIcon({
      pluginId: 'github',
      render: () => 'gh',
    });
    expect(reg.resolveConnectionFields('github')?.pluginId).toBe('github');
    expect(reg.resolveSourceIcon('missing')).toBeUndefined();
    expect(reg.listConnectionPluginIds()).toEqual(['github']);
  });

  it('registers feature settings sections and commands', () => {
    const reg = new DefaultUiContributionRegistry();
    reg.registerSettingsSection({
      id: 'feat.demo',
      pluginId: 'feat.demo',
      labelKey: 'demo',
      order: 2,
      component: () => null,
    });
    reg.registerSettingsSection({
      id: 'feat.early',
      pluginId: 'feat.early',
      labelKey: 'early',
      order: 1,
      component: () => null,
    });
    reg.registerCommand({
      id: 'feat.demo.cmd',
      pluginId: 'feat.demo',
      labelKey: 'cmd',
      run: () => undefined,
    });
    expect(reg.listSettingsSections().map(s => s.id)).toEqual([
      'feat.early',
      'feat.demo',
    ]);
    expect(reg.listCommands().map(c => c.id)).toEqual(['feat.demo.cmd']);
    expect(reg.unregisterSettingsSection('feat.demo')).toBe(true);
    expect(reg.resolveSettingsSection('feat.demo')).toBeUndefined();
  });

  it('registers activity views and rejects builtin ids', () => {
    const reg = new DefaultUiContributionRegistry();
    const listener = vi.fn();
    const unsubscribe = reg.subscribeActivityViews(listener);
    reg.registerActivityView({
      id: 'library',
      pluginId: 'demo',
      labelKey: 'library',
      component: () => null,
    });
    reg.registerActivityView({
      id: 'demo.reader',
      pluginId: 'demo',
      labelKey: 'plugin.demo.reader',
      order: 2,
      component: () => null,
    });
    reg.registerActivityView({
      id: 'demo.notes',
      pluginId: 'demo',
      labelKey: 'plugin.demo.notes',
      order: 1,
      component: () => null,
    });
    expect(reg.listActivityViews().map(view => view.id)).toEqual([
      'demo.notes',
      'demo.reader',
    ]);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(reg.unregisterActivityView('demo.reader')).toBe(true);
    expect(reg.listActivityViews().map(view => view.id)).toEqual([
      'demo.notes',
    ]);
    unsubscribe();
  });

  it('returns undefined when nothing matches', () => {
    const reg = new DefaultUiContributionRegistry();
    expect(
      reg.resolvePreview({ name: 'x.bin', kind: 'other' }),
    ).toBeUndefined();
  });

  it('unregisters preview / connection / icon by id', () => {
    const reg = new DefaultUiContributionRegistry();
    reg.registerPreview({
      id: 'kind.pdf',
      match: input => input.kind === 'pdf',
      component: () => null,
    });
    reg.registerConnectionFields({
      pluginId: 'github',
      component: () => null,
    });
    reg.registerSourceIcon({
      pluginId: 'github',
      render: () => null,
    });

    expect(reg.unregisterPreview('kind.pdf')).toBe(true);
    expect(reg.resolvePreview({ name: 'a.pdf', kind: 'pdf' })).toBeUndefined();
    expect(reg.unregisterConnectionFields('github')).toBe(true);
    expect(reg.resolveConnectionFields('github')).toBeUndefined();
    expect(reg.unregisterSourceIcon('github')).toBe(true);
    expect(reg.resolveSourceIcon('github')).toBeUndefined();
  });

  it('resolves kind actions and mirrors editor / process tables', () => {
    const reg = new DefaultUiContributionRegistry();
    reg.registerKindAction({
      id: 'kind.markdown.edit',
      order: 10,
      match: input => input.kind === 'markdown',
      labelKey: 'md.edit',
      panel: 'editor',
      placement: 'modal',
      component: () => null,
    });
    reg.registerKindAction({
      id: 'kind.image.process',
      order: 5,
      match: input => input.kind === 'image',
      labelKey: 'img.process',
      panel: 'process',
      component: () => null,
    });

    expect(reg.resolveEditor({ name: 'a.md', kind: 'markdown' })?.id).toBe(
      'kind.markdown.edit',
    );
    expect(reg.resolveProcess({ name: 'a.jpg', kind: 'image' })?.id).toBe(
      'kind.image.process',
    );

    expect(
      reg.listKindActions({ name: 'a.md', kind: 'markdown' }, 'single'),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'kind.markdown.edit',
          panel: 'editor',
        }),
      ]),
    );

    expect(reg.unregisterKindAction('kind.markdown.edit')).toBe(true);
    expect(
      reg.resolveEditor({ name: 'a.md', kind: 'markdown' }),
    ).toBeUndefined();
    expect(
      reg.listKindActions({ name: 'a.md', kind: 'markdown' }, 'single'),
    ).toEqual([]);
    expect(reg.unregisterKindAction('kind.image.process')).toBe(true);
    expect(
      reg.resolveProcess({ name: 'a.jpg', kind: 'image' }),
    ).toBeUndefined();
  });
});
