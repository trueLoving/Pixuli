import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { readerManifest } from '../manifest';

/** 本插件词条 key：`plugin.ext.reader.*` */
export function readerLocale(key: string): string {
  return pluginLocaleKey(readerManifest.id, key);
}
