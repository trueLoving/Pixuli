import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { imageHostManifest } from '../manifest';

/** 本插件词条 key：`plugin.feature.image-host.*` */
export function imageHostLocale(key: string): string {
  return pluginLocaleKey(imageHostManifest.id, key);
}
