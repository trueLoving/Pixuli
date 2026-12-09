import { pluginLocaleKey } from '@pixuli/core/plugin-runtime';
import { operationLogManifest } from '../manifest';

/** 本插件词条 key：`plugin.feature.operation-log.*` */
export function opLogLocale(key: string): string {
  return pluginLocaleKey(operationLogManifest.id, key);
}
