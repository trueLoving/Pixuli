import type { PluginLocaleResources } from '@pixuli/core/plugin-runtime';
import enUS from './en-US.json';
import zhCN from './zh-CN.json';

export const readerLocaleResources: PluginLocaleResources = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export { readerLocale } from './keys';
