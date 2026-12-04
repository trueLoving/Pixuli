import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { markdownKindManifest } from '../manifest';

/** 本插件词条 key：`plugin.kind.markdown.*` */
export function mdLocale(key: string): string {
  return pluginLocaleKey(markdownKindManifest.id, key);
}
