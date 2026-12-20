import {
  canWriteSettingToLayer,
  isSettingsMetaKey,
  type SettingScopeResolver,
} from './scope';
import type { SettingsFile } from './types';

export interface MergeSettingsLayersInput {
  /** 代码 / schema 默认；仅填尚未被上层写出的键 */
  defaults?: Record<string, unknown>;
  user?: SettingsFile | null;
  workspace?: SettingsFile | null;
  /** 缺省按前缀推断；传入插件 schema 的 scopeOf 以尊重声明 */
  scopeOf?: SettingScopeResolver;
}

function assignLayer(
  out: Record<string, unknown>,
  file: SettingsFile | Record<string, unknown> | null | undefined,
  layer: 'user' | 'workspace' | 'defaults',
  scopeOf?: SettingScopeResolver,
): void {
  if (!file) return;
  for (const [key, value] of Object.entries(file)) {
    if (isSettingsMetaKey(key)) continue;
    if (layer !== 'defaults' && !canWriteSettingToLayer(key, layer, scopeOf)) {
      continue;
    }
    out[key] = value;
  }
}

/**
 * 默认 < 用户 < 工作区。
 * 工作区文件里的 application / machine 键忽略。
 */
export function mergeSettingsLayers(
  input: MergeSettingsLayersInput,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  assignLayer(out, input.defaults, 'defaults');
  assignLayer(out, input.user, 'user', input.scopeOf);
  assignLayer(out, input.workspace, 'workspace', input.scopeOf);
  return out;
}

export function getSetting(
  merged: Record<string, unknown>,
  key: string,
): unknown {
  return merged[key];
}
