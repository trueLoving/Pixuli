import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { imageKindManifest } from '../manifest';

/** 本插件词条 key：`plugin.kind.image.*` */
export function imgLocale(key: string): string {
  return pluginLocaleKey(imageKindManifest.id, key);
}
