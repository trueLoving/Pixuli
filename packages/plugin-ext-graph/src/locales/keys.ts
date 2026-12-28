import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { graphManifest } from '../manifest';

/** 本插件词条 key：`plugin.ext.graph.*` */
export function graphLocale(key: string): string {
  return pluginLocaleKey(graphManifest.id, key);
}
