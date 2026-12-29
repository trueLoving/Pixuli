import {
  collectPreferredIngestSources,
  formatIngestAcceptTypesLabel,
  mergeKindIngestAccept,
  type KindIngestSource,
} from '@pixuli/core/kinds';
import { kindRegistry } from '@/kinds/registry';
import { resolveAvailableIngestSources } from './platformIngestCapabilities';

/** 当前已注册 Kind 合并后的专用类型；入库不再用它限制可选文件 */
export function getRegisteredKindIngestAccept():
  | Record<string, string[]>
  | undefined {
  return mergeKindIngestAccept(kindRegistry.listManifests());
}

/** 由 Kind accept 推导的可读类型文案，如 `JPG · PNG · PDF · MP4` */
export function getRegisteredKindIngestTypesLabel(): string {
  return formatIngestAcceptTypesLabel(getRegisteredKindIngestAccept());
}

/** 各 Kind 声明的来源并集（尚未与平台取交） */
export function getRegisteredPreferredIngestSources(): KindIngestSource[] {
  return collectPreferredIngestSources(kindRegistry.listManifests());
}

/** 最终可展示的采集入口：Kind 声明 ∩ 当前平台能力 */
export function getAvailableIngestSources(): KindIngestSource[] {
  return resolveAvailableIngestSources(getRegisteredPreferredIngestSources());
}
