import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from '../manifest';

/** 本插件词条 key：`plugin.feature.lan-share.*` */
export function lanLocale(key: string): string {
  return pluginLocaleKey(lanShareManifest.id, key);
}
