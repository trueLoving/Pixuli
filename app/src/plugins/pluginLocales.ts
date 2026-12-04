import { deepMerge } from '@pixuli/core/locales';
import {
  nestPluginLocaleMessages,
  type PluginLocaleContribution,
  type PluginLocaleResources,
} from '@pixuli/core/plugin-runtime';
import i18n from '@/i18n';

const SUPPORTED_LANGS = ['zh-CN', 'en-US'] as const;

const registry = new Map<string, PluginLocaleResources>();
let pendingInitListener = false;

function buildPluginRoot(lang: string): Record<string, unknown> {
  let merged: Record<string, unknown> = { plugin: {} };
  for (const [pluginId, resources] of registry) {
    const messages = resources[lang];
    if (!messages) continue;
    merged = deepMerge(merged, nestPluginLocaleMessages(pluginId, messages));
  }
  return (merged.plugin as Record<string, unknown>) ?? {};
}

function syncToI18n(): void {
  if (!i18n.isInitialized) {
    // Runtime 可能在 i18n.init 完成前 onload；就绪后再灌入
    if (!pendingInitListener) {
      pendingInitListener = true;
      i18n.on('initialized', () => {
        pendingInitListener = false;
        syncToI18n();
      });
    }
    return;
  }
  for (const lang of SUPPORTED_LANGS) {
    const pluginRoot = buildPluginRoot(lang);
    // deep=false：整键替换 plugin，避免卸载后残留旧词条
    i18n.addResourceBundle(
      lang,
      'translation',
      { plugin: pluginRoot },
      true,
      false,
    );
    // i18next 对空对象覆盖偶发不彻底；再写回一次确保卸载干净
    const bundle = i18n.getResourceBundle(lang, 'translation') as
      | Record<string, unknown>
      | undefined;
    if (bundle) bundle.plugin = pluginRoot;
  }
}

export function registerPluginLocales(
  contribution: PluginLocaleContribution,
): void {
  registry.set(contribution.pluginId, contribution.resources);
  syncToI18n();
}

export function unregisterPluginLocales(pluginId: string): boolean {
  const existed = registry.delete(pluginId);
  if (existed) syncToI18n();
  return existed;
}

/** 测试用：清空已注册插件语言包 */
export function resetPluginLocalesForTests(): void {
  registry.clear();
  syncToI18n();
}
