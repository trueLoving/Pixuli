import { describe, expect, it } from 'vitest';
import { nestPluginLocaleMessages, pluginLocaleKey } from '../locales';

describe('plugin locales helpers', () => {
  it('builds dotted keys under plugin.', () => {
    expect(pluginLocaleKey('kind.markdown', 'loading')).toBe(
      'plugin.kind.markdown.loading',
    );
  });

  it('nests messages by pluginId segments', () => {
    expect(nestPluginLocaleMessages('kind.markdown', { loading: '…' })).toEqual(
      {
        plugin: { kind: { markdown: { loading: '…' } } },
      },
    );
  });

  it('keeps hyphenated pluginId segments', () => {
    expect(pluginLocaleKey('feature.lan-share', 'title')).toBe(
      'plugin.feature.lan-share.title',
    );
    expect(
      nestPluginLocaleMessages('feature.lan-share', { title: 'LAN' }),
    ).toEqual({
      plugin: { feature: { 'lan-share': { title: 'LAN' } } },
    });
  });
});
