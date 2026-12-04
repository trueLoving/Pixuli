import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import {
  registerPluginLocales,
  resetPluginLocalesForTests,
  unregisterPluginLocales,
} from '../pluginLocales';

describe('pluginLocales', () => {
  beforeEach(() => {
    resetPluginLocalesForTests();
  });

  it('merges registered resources under plugin.<id>', async () => {
    if (!i18n.isInitialized) {
      await i18n.init();
    }
    registerPluginLocales({
      pluginId: 'kind.demo',
      resources: {
        'zh-CN': { loading: '加载演示…' },
        'en-US': { loading: 'Loading demo…' },
      },
    });
    await i18n.changeLanguage('zh-CN');
    expect(i18n.t('plugin.kind.demo.loading')).toBe('加载演示…');
    await i18n.changeLanguage('en-US');
    expect(i18n.t('plugin.kind.demo.loading')).toBe('Loading demo…');
  });

  it('removes messages on unregister', async () => {
    if (!i18n.isInitialized) {
      await i18n.init();
    }
    registerPluginLocales({
      pluginId: 'kind.demo',
      resources: { 'zh-CN': { loading: '加载演示…' } },
    });
    expect(unregisterPluginLocales('kind.demo')).toBe(true);
    await i18n.changeLanguage('zh-CN');
    expect(i18n.t('plugin.kind.demo.loading')).toBe('plugin.kind.demo.loading');
  });
});
