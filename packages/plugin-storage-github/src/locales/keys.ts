import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { githubManifest } from '../manifest';

/** 本插件词条：`plugin.<id>.*` */
export function ghLocale(key: string): string {
  return pluginLocaleKey(githubManifest.id, key);
}
