import { inferSettingScope, isSettingsMetaKey } from './scope';
import type { SettingsFile, SettingsScope } from './types';
import { mergeSettingsLayers } from './merge';

export type PluginSettingType = 'string' | 'number' | 'boolean';

export type PluginSettingValue = string | number | boolean;

/** 插件在 manifest `contributes.settings` 中声明的一项设置 */
export interface PluginSettingDefinition {
  /** 点分键，必须落在插件命名空间内（默认 pluginId） */
  key: string;
  type: PluginSettingType;
  default: PluginSettingValue;
  scope: SettingsScope;
  /** 仅 `type: 'string'`：允许的取值 */
  enum?: readonly string[];
  /** 仅 `type: 'number'` */
  min?: number;
  max?: number;
  /** 设置页文案 i18n key（插件自己的 locale） */
  titleKey?: string;
  descriptionKey?: string;
}

export type PluginSettingParseResult =
  | { ok: true; value: PluginSettingValue }
  | { ok: false };

const SCOPES = new Set<SettingsScope>(['application', 'machine', 'workspace']);
const TYPES = new Set<PluginSettingType>(['string', 'number', 'boolean']);

export function parsePluginSettingValue(
  def: PluginSettingDefinition,
  raw: unknown,
): PluginSettingParseResult {
  if (def.type === 'boolean') {
    return typeof raw === 'boolean' ? { ok: true, value: raw } : { ok: false };
  }
  if (def.type === 'number') {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return { ok: false };
    if (def.min != null && raw < def.min) return { ok: false };
    if (def.max != null && raw > def.max) return { ok: false };
    return { ok: true, value: raw };
  }
  if (typeof raw !== 'string') return { ok: false };
  if (def.enum && !def.enum.includes(raw)) return { ok: false };
  return { ok: true, value: raw };
}

/** 未写出或校验失败 → 默认值（单键回退，不拖垮整份设置） */
export function resolvePluginSettingValue(
  def: PluginSettingDefinition,
  raw: unknown,
): PluginSettingValue {
  if (raw === undefined) return def.default;
  const parsed = parsePluginSettingValue(def, raw);
  return parsed.ok ? parsed.value : def.default;
}

function validateDefinition(
  def: PluginSettingDefinition,
  namespace: string,
): void {
  if (!def || typeof def !== 'object') {
    throw new Error('Setting definition must be an object');
  }
  const { key } = def;
  if (typeof key !== 'string' || !key.startsWith(`${namespace}.`)) {
    throw new Error(
      `Setting key "${String(key)}" must start with "${namespace}."`,
    );
  }
  if (key.length === namespace.length + 1 || isSettingsMetaKey(key)) {
    throw new Error(`Invalid setting key: ${key}`);
  }
  if (!TYPES.has(def.type)) {
    throw new Error(`Setting ${key}: unsupported type`);
  }
  if (!SCOPES.has(def.scope)) {
    throw new Error(
      `Setting ${key}: scope must be application | machine | workspace`,
    );
  }
  if (!parsePluginSettingValue(def, def.default).ok) {
    throw new Error(`Setting ${key}: default does not match its schema`);
  }
}

function assertNamespace(namespace: string): void {
  if (
    typeof namespace !== 'string' ||
    !namespace.trim() ||
    namespace === 'app' ||
    namespace.startsWith('app.')
  ) {
    throw new Error(`Invalid settings namespace: ${String(namespace)}`);
  }
}

export interface SettingsLayersView {
  user?: SettingsFile | null;
  workspace?: SettingsFile | null;
}

export interface PluginSettingReadResult {
  value: PluginSettingValue;
  /** 用户 / 工作区层是否显式写出过（且层允许） */
  isSet: boolean;
}

/** 插件设置 schema：key → 定义 / scope / 默认值 */
export class SettingsSchemaRegistry {
  private readonly byKey = new Map<
    string,
    { pluginId: string; def: PluginSettingDefinition }
  >();
  private readonly byPlugin = new Map<string, string[]>();

  /** 同一插件重复注册会整体替换；任何一项非法则不改动已有注册 */
  register(
    pluginId: string,
    namespace: string,
    definitions: readonly PluginSettingDefinition[],
  ): void {
    assertNamespace(namespace);
    const seen = new Set<string>();
    for (const def of definitions) {
      validateDefinition(def, namespace);
      if (seen.has(def.key)) {
        throw new Error(`Duplicate setting key: ${def.key}`);
      }
      seen.add(def.key);
      const owner = this.byKey.get(def.key);
      if (owner && owner.pluginId !== pluginId) {
        throw new Error(
          `Setting ${def.key} is already declared by ${owner.pluginId}`,
        );
      }
    }
    this.unregister(pluginId);
    for (const def of definitions) {
      this.byKey.set(def.key, { pluginId, def });
    }
    this.byPlugin.set(
      pluginId,
      definitions.map(def => def.key),
    );
  }

  unregister(pluginId: string): void {
    for (const key of this.byPlugin.get(pluginId) ?? []) {
      this.byKey.delete(key);
    }
    this.byPlugin.delete(pluginId);
  }

  get(key: string): PluginSettingDefinition | undefined {
    return this.byKey.get(key)?.def;
  }

  ownerOf(key: string): string | undefined {
    return this.byKey.get(key)?.pluginId;
  }

  list(pluginId?: string): PluginSettingDefinition[] {
    const defs = [...this.byKey.values()];
    return (
      pluginId ? defs.filter(item => item.pluginId === pluginId) : defs
    ).map(item => item.def);
  }

  /** 已声明键用声明的 scope；其余按前缀推断 */
  scopeOf = (key: string): SettingsScope =>
    this.byKey.get(key)?.def.scope ?? inferSettingScope(key);

  defaults(): Record<string, PluginSettingValue> {
    const out: Record<string, PluginSettingValue> = {};
    for (const { def } of this.byKey.values()) out[def.key] = def.default;
    return out;
  }

  read(layers: SettingsLayersView, key: string): PluginSettingReadResult {
    const def = this.get(key);
    if (!def) throw new Error(`Unknown plugin setting: ${key}`);
    const written = mergeSettingsLayers({
      user: layers.user,
      workspace: layers.workspace,
      scopeOf: this.scopeOf,
    });
    const raw = written[key];
    const parsed = raw === undefined ? null : parsePluginSettingValue(def, raw);
    return {
      value: parsed?.ok ? parsed.value : def.default,
      isSet: parsed?.ok === true,
    };
  }
}
