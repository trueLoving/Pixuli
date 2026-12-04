import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { pdfKindManifest } from '../manifest';

/** 本插件词条 key：`plugin.kind.pdf.*` */
export function pdfLocale(key: string): string {
  return pluginLocaleKey(pdfKindManifest.id, key);
}
