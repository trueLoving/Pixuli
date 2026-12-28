import { describe, expect, it } from 'vitest';
import {
  emptyUserSettings,
  getAppShellSettings,
  parseUserSettings,
  parseUserSettingsText,
  patchAppShellSettings,
} from '../userSettings';

const defaults = {
  language: 'zh-CN' as const,
  theme: 'system' as const,
  activityBar: [
    { id: 'library', visible: true },
    { id: 'settings', visible: true },
  ],
};

describe('parseUserSettings', () => {
  it('returns empty file for null', () => {
    expect(parseUserSettings(null)).toEqual(emptyUserSettings());
  });

  it('keeps valid app keys and drops invalid ones', () => {
    const file = parseUserSettings({
      schemaVersion: 1,
      'app.language': 'en',
      'app.theme': 'nope',
      'app.activityBar': [{ id: 'library', visible: false }, { id: 1 }],
      'library.viewMode': 'grid',
    });
    expect(file['app.language']).toBe('en-US');
    expect(file['app.theme']).toBeUndefined();
    expect(file['app.activityBar']).toEqual([
      { id: 'library', visible: false },
    ]);
    expect(file['library.viewMode']).toBe('grid');
  });

  it('parses text JSON and tolerates garbage', () => {
    expect(parseUserSettingsText('{')).toEqual(emptyUserSettings());
    expect(
      parseUserSettingsText('{"app.theme":"dark","schemaVersion":1}'),
    ).toMatchObject({ 'app.theme': 'dark', schemaVersion: 1 });
  });
});

describe('getAppShellSettings / patchAppShellSettings', () => {
  it('fills defaults for missing keys', () => {
    expect(getAppShellSettings(emptyUserSettings(), defaults)).toEqual(
      defaults,
    );
  });

  it('patches only provided shell keys', () => {
    const base = parseUserSettings({
      'app.language': 'zh-CN',
      'app.theme': 'light',
      'other.key': 1,
    });
    const next = patchAppShellSettings(base, {
      theme: 'dark',
      activityBar: [{ id: 'sync', visible: true }],
    });
    expect(next['app.language']).toBe('zh-CN');
    expect(next['app.theme']).toBe('dark');
    expect(next['app.activityBar']).toEqual([{ id: 'sync', visible: true }]);
    expect(next['other.key']).toBe(1);
  });
});
