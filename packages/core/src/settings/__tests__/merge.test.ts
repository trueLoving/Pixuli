import { describe, expect, it } from 'vitest';
import { mergeSettingsLayers, getSetting } from '../merge';
import {
  canWriteSettingToLayer,
  inferSettingScope,
  patchSettingsFile,
  sanitizeWorkspaceSettings,
} from '../scope';
import { parseUserSettings } from '../userSettings';

describe('inferSettingScope', () => {
  it('treats app.* as application and other keys as workspace by default', () => {
    expect(inferSettingScope('app.theme')).toBe('application');
    expect(inferSettingScope('app.language')).toBe('application');
    expect(inferSettingScope('lanShare.deviceName')).toBe('workspace');
    expect(inferSettingScope('library.viewMode')).toBe('workspace');
    expect(inferSettingScope('ext.notes.root')).toBe('workspace');
  });

  it('blocks application/machine writes on the workspace layer', () => {
    expect(canWriteSettingToLayer('app.theme', 'workspace')).toBe(false);
    expect(
      canWriteSettingToLayer(
        'lanShare.deviceName',
        'workspace',
        () => 'machine',
      ),
    ).toBe(false);
    expect(canWriteSettingToLayer('library.viewMode', 'workspace')).toBe(true);
    expect(canWriteSettingToLayer('app.theme', 'user')).toBe(true);
  });
});

describe('mergeSettingsLayers', () => {
  it('applies default < user < workspace', () => {
    const merged = mergeSettingsLayers({
      defaults: { 'library.viewMode': 'grid', 'sync.pullModeDefault': 'lazy' },
      user: parseUserSettings({
        schemaVersion: 1,
        'app.theme': 'dark',
        'library.viewMode': 'list',
        'lanShare.deviceName': 'Mac',
      }),
      workspace: parseUserSettings({
        schemaVersion: 1,
        'library.viewMode': 'grid',
        'sync.ignorePatterns': ['tmp/**'],
        'app.theme': 'light',
        'lanShare.deviceName': 'Hijack',
      }),
      scopeOf: key =>
        key === 'lanShare.deviceName' ? 'machine' : inferSettingScope(key),
    });
    expect(getSetting(merged, 'app.theme')).toBe('dark');
    expect(getSetting(merged, 'lanShare.deviceName')).toBe('Mac');
    expect(getSetting(merged, 'library.viewMode')).toBe('grid');
    expect(getSetting(merged, 'sync.ignorePatterns')).toEqual(['tmp/**']);
    expect(getSetting(merged, 'sync.pullModeDefault')).toBe('lazy');
  });

  it('keeps user values when workspace is missing', () => {
    const merged = mergeSettingsLayers({
      user: parseUserSettings({ 'library.viewMode': 'list' }),
      workspace: null,
    });
    expect(merged['library.viewMode']).toBe('list');
  });
});

describe('sanitizeWorkspaceSettings / patchSettingsFile', () => {
  it('strips user-only keys from a workspace file', () => {
    const sanitized = sanitizeWorkspaceSettings(
      parseUserSettings({
        'app.theme': 'dark',
        'lanShare.deviceName': 'Mac',
        'library.viewMode': 'list',
      }),
    );
    expect(sanitized['app.theme']).toBeUndefined();
    expect(sanitized['lanShare.deviceName']).toBe('Mac');
    expect(sanitized['library.viewMode']).toBe('list');
  });

  it('ignores application keys when patching the workspace layer', () => {
    const next = patchSettingsFile(
      parseUserSettings({ 'library.viewMode': 'grid' }),
      { 'app.theme': 'dark', 'library.viewMode': 'list' },
      'workspace',
    );
    expect(next['app.theme']).toBeUndefined();
    expect(next['library.viewMode']).toBe('list');
  });
});
