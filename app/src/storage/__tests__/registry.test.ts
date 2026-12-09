import { describe, it, expect } from 'vitest';
import {
  isStoragePluginRegistered,
  listStoragePluginManifests,
} from '../registry';

describe('storage registry (REF-310 / W3)', () => {
  it('默认注册 github；gitee builtin 默认关闭故未进 registry', () => {
    const ids = listStoragePluginManifests().map(m => m.id);
    expect(ids).toContain('github');
    expect(ids).not.toContain('gitee');
    expect(isStoragePluginRegistered('github')).toBe(true);
    expect(isStoragePluginRegistered('gitee')).toBe(false);
  });
});
