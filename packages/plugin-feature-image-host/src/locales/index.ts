import type { PluginLocaleResources } from '@pixuli/core/plugin-runtime';
import enUS from './en-US.json';
import zhCN from './zh-CN.json';

export const imageHostLocaleResources: PluginLocaleResources = {
  'zh-CN': zhCN,
  'en-US': enUS,
};

export { imageHostLocale } from './keys';
