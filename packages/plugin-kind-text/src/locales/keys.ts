import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { textKindManifest } from '../manifest';

/** 本插件词条 key：`plugin.kind.text.*` */
export function textLocale(key: string): string {
  return pluginLocaleKey(textKindManifest.id, key);
}
