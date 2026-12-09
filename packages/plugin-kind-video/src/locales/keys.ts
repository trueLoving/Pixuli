import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { videoKindManifest } from '../manifest';

/** 本插件词条 key：`plugin.kind.video.*` */
export function videoLocale(key: string): string {
  return pluginLocaleKey(videoKindManifest.id, key);
}
