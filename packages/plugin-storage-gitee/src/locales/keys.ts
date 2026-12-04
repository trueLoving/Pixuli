import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { giteeManifest } from '../manifest';

/** 本插件词条：`plugin.<id>.*` */
export function geLocale(key: string): string {
  return pluginLocaleKey(giteeManifest.id, key);
}
