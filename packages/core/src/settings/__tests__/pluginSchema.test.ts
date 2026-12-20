import { describe, expect, it } from 'vitest';
import { mergeSettingsLayers } from '../merge';
import {
  SettingsSchemaRegistry,
  parsePluginSettingValue,
  resolvePluginSettingValue,
  type PluginSettingDefinition,
} from '../pluginSchema';
import { patchSettingsFile } from '../scope';
import { parseUserSettings } from '../userSettings';

const ROOT: PluginSettingDefinition = {
  key: 'ext.notes.root',
  type: 'string',
  default: '',
  scope: 'workspace',
};

const DEVICE: PluginSettingDefinition = {
  key: 'ext.notes.deviceTag',
  type: 'string',
  default: 'none',
  scope: 'machine',
};

describe('parsePluginSettingValue', () => {
  it('checks type, enum and number range', () => {
    const mode: PluginSettingDefinition = {
      key: 'x.mode',
      type: 'string',
      default: 'a',
      enum: ['a', 'b'],
      scope: 'workspace',
    };
    expect(parsePluginSettingValue(mode, 'b')).toEqual({
      ok: true,
      value: 'b',
    });
    expect(parsePluginSettingValue(mode, 'c').ok).toBe(false);
    expect(parsePluginSettingValue(mode, 1).ok).toBe(false);

    const width: PluginSettingDefinition = {
      key: 'x.width',
      type: 'number',
      default: 10,
      min: 5,
      max: 20,
      scope: 'workspace',
    };
    expect(parsePluginSettingValue(width, 12).ok).toBe(true);
    expect(parsePluginSettingValue(width, 4).ok).toBe(false);
    expect(parsePluginSettingValue(width, Number.NaN).ok).toBe(false);
  });

  it('falls back to the default when a stored value is invalid', () => {
    expect(resolvePluginSettingValue(ROOT, undefined)).toBe('');
    expect(resolvePluginSettingValue(ROOT, 'notes')).toBe('notes');
    expect(resolvePluginSettingValue(ROOT, 42)).toBe('');
  });
});

describe('SettingsSchemaRegistry', () => {
  it('registers definitions inside the namespace only', () => {
    const registry = new SettingsSchemaRegistry();
    registry.register('ext.notes', 'ext.notes', [ROOT]);
    expect(registry.get('ext.notes.root')).toEqual(ROOT);
    expect(registry.ownerOf('ext.notes.root')).toBe('ext.notes');
    expect(registry.defaults()).toEqual({ 'ext.notes.root': '' });

    expect(() =>
      registry.register('ext.notes', 'ext.notes', [
        { ...ROOT, key: 'other.root' },
      ]),
    ).toThrow(/must start with/);
    expect(() =>
      registry.register('app', 'app', [{ ...ROOT, key: 'app.theme' }]),
    ).toThrow(/Invalid settings namespace/);
  });

  it('rejects bad defaults, duplicates and keys owned by another plugin', () => {
    const registry = new SettingsSchemaRegistry();
    expect(() =>
      registry.register('p', 'p', [
        {
          key: 'p.n',
          type: 'number',
          default: 'x' as never,
          scope: 'workspace',
        },
      ]),
    ).toThrow(/default/);
    expect(() =>
      registry.register('p', 'p', [
        { key: 'p.a', type: 'boolean', default: true, scope: 'workspace' },
        { key: 'p.a', type: 'boolean', default: false, scope: 'workspace' },
      ]),
    ).toThrow(/Duplicate/);

    registry.register('p', 'p', [
      { key: 'p.a', type: 'boolean', default: true, scope: 'workspace' },
    ]);
    expect(() =>
      registry.register('q', 'p', [
        { key: 'p.a', type: 'boolean', default: true, scope: 'workspace' },
      ]),
    ).toThrow(/already declared/);
  });

  it('keeps previous registration when a replacement is invalid', () => {
    const registry = new SettingsSchemaRegistry();
    registry.register('ext.notes', 'ext.notes', [ROOT]);
    expect(() =>
      registry.register('ext.notes', 'ext.notes', [
        { ...ROOT, key: 'wrong.root' },
      ]),
    ).toThrow();
    expect(registry.get('ext.notes.root')).toBeDefined();
    registry.unregister('ext.notes');
    expect(registry.get('ext.notes.root')).toBeUndefined();
  });

  it('uses the declared scope and ignores machine keys written in a workspace file', () => {
    const registry = new SettingsSchemaRegistry();
    registry.register('ext.notes', 'ext.notes', [ROOT, DEVICE]);
    expect(registry.scopeOf('ext.notes.deviceTag')).toBe('machine');
    expect(registry.scopeOf('ext.notes.root')).toBe('workspace');

    const user = parseUserSettings({ 'ext.notes.deviceTag': 'mine' });
    const workspace = parseUserSettings({
      'ext.notes.deviceTag': 'hijack',
      'ext.notes.root': 'notes',
    });
    const merged = mergeSettingsLayers({
      defaults: registry.defaults(),
      user,
      workspace,
      scopeOf: registry.scopeOf,
    });
    expect(merged['ext.notes.deviceTag']).toBe('mine');
    expect(merged['ext.notes.root']).toBe('notes');

    expect(registry.read({ user, workspace }, 'ext.notes.deviceTag')).toEqual({
      value: 'mine',
      isSet: true,
    });
  });

  it('reports isSet and falls back on invalid stored values', () => {
    const registry = new SettingsSchemaRegistry();
    registry.register('ext.notes', 'ext.notes', [ROOT]);
    expect(registry.read({}, 'ext.notes.root')).toEqual({
      value: '',
      isSet: false,
    });
    expect(
      registry.read(
        { workspace: parseUserSettings({ 'ext.notes.root': 'diary' }) },
        'ext.notes.root',
      ),
    ).toEqual({ value: 'diary', isSet: true });
    expect(
      registry.read(
        { workspace: parseUserSettings({ 'ext.notes.root': 7 }) },
        'ext.notes.root',
      ),
    ).toEqual({ value: '', isSet: false });
    expect(() => registry.read({}, 'ext.notes.missing')).toThrow(/Unknown/);
  });

  it('refuses to patch machine keys into the workspace layer when given the schema scope', () => {
    const registry = new SettingsSchemaRegistry();
    registry.register('ext.notes', 'ext.notes', [DEVICE]);
    const next = patchSettingsFile(
      parseUserSettings({}),
      { 'ext.notes.deviceTag': 'x' },
      'workspace',
      registry.scopeOf,
    );
    expect(next['ext.notes.deviceTag']).toBeUndefined();
  });
});
