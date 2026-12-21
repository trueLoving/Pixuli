import { describe, expect, it } from 'vitest';
import { applyJsoncObject, parseJsonc } from '../jsonc';
import { parseUserSettingsText } from '../userSettings';

describe('JSONC settings', () => {
  it('reads comments and trailing commas', () => {
    const text = `{
      // 语言
      "app.language": "zh-CN",
      /* 主题 */
      "app.theme": "dark",
      "note": "https://example.com//path, }",
    }`;
    expect(parseJsonc(text)).toEqual({
      'app.language': 'zh-CN',
      'app.theme': 'dark',
      note: 'https://example.com//path, }',
    });
    expect(parseUserSettingsText(text)['app.theme']).toBe('dark');
  });

  it('keeps comments when a value changes', () => {
    const original = `{
  // 界面语言
  "app.language": "zh-CN",
  /* 外观 */
  "app.theme": "dark",
}
`;
    const next = applyJsoncObject(original, {
      'app.language': 'zh-CN',
      'app.theme': 'light',
    });
    expect(next).toContain('// 界面语言');
    expect(next).toContain('/* 外观 */');
    expect(parseJsonc(next)).toEqual({
      'app.language': 'zh-CN',
      'app.theme': 'light',
    });
  });

  it('adds and removes keys while keeping valid JSONC', () => {
    const original = `{
  // keep
  "app.theme": "dark",
  "old.key": 1,
}
`;
    const next = applyJsoncObject(original, {
      'app.theme': 'dark',
      'sync.pullModeDefault': 'lazy',
      'app.activityBar': [{ id: 'library', visible: true }],
    });
    expect(next).toContain('// keep');
    expect(parseJsonc(next)).toEqual({
      'app.theme': 'dark',
      'sync.pullModeDefault': 'lazy',
      'app.activityBar': [{ id: 'library', visible: true }],
    });
  });

  it('adds keys to an empty object and after a removed last key', () => {
    expect(parseJsonc(applyJsoncObject('{\n}\n', { a: 1 }))).toEqual({ a: 1 });
    const next = applyJsoncObject('{\n  "a": 1,\n  "b": 2\n}\n', {
      a: 1,
      c: 3,
    });
    expect(parseJsonc(next)).toEqual({ a: 1, c: 3 });
  });
});
