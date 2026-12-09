import { describe, expect, it } from 'vitest';
import {
  firstVisibleActivityView,
  moveActivityBarEntry,
  normalizeActivityBarEntries,
  placeActivityBarEntry,
  reconcileActivityBarEntries,
  reorderActivityBarEntry,
  resolveActivityBarEntries,
} from '../activityBarPrefs';

describe('activity bar prefs', () => {
  it('appends missing catalog items and keeps saved order', () => {
    expect(
      normalizeActivityBarEntries([
        { id: 'settings', visible: true },
        { id: 'library', visible: true },
        { id: 'nope', visible: true },
      ]),
    ).toEqual([
      { id: 'settings', visible: true },
      { id: 'library', visible: true },
      { id: 'nope', visible: true },
      { id: 'sync', visible: true },
      { id: 'keyboard', visible: true },
      { id: 'workspaces', visible: true },
    ]);
  });

  it('drops unregistered ids and appends a new plugin view', () => {
    const stored = normalizeActivityBarEntries([
      { id: 'settings', visible: true },
      { id: 'reader', visible: false },
      { id: 'library', visible: true },
      { id: 'nope', visible: true },
    ]);
    expect(
      resolveActivityBarEntries(stored, ['reader', 'notes']).map(entry => ({
        id: entry.id,
        visible: entry.visible,
      })),
    ).toEqual([
      { id: 'settings', visible: true },
      { id: 'reader', visible: false },
      { id: 'library', visible: true },
      { id: 'sync', visible: true },
      { id: 'keyboard', visible: true },
      { id: 'workspaces', visible: true },
      { id: 'notes', visible: true },
    ]);
  });

  it('keeps saved plugin slots before first load, then drops after uninstall', () => {
    const stored = normalizeActivityBarEntries([
      { id: 'settings', visible: true },
      { id: 'ext.notes', visible: true },
      { id: 'library', visible: true },
    ]);
    // 启动瞬间还没有注册任何插件视图：不要清掉已保存顺序
    expect(
      reconcileActivityBarEntries(stored, [], []).map(entry => entry.id),
    ).toEqual([
      'settings',
      'ext.notes',
      'library',
      'sync',
      'keyboard',
      'workspaces',
    ]);
    // 插件加载后仍保持原位
    expect(
      reconcileActivityBarEntries(stored, ['ext.notes'], []).map(
        entry => entry.id,
      ),
    ).toEqual([
      'settings',
      'ext.notes',
      'library',
      'sync',
      'keyboard',
      'workspaces',
    ]);
    // 本会话曾加载过、现在消失 → 卸载，移除存储位
    expect(
      reconcileActivityBarEntries(stored, [], ['ext.notes']).map(
        entry => entry.id,
      ),
    ).toEqual(['settings', 'library', 'sync', 'keyboard', 'workspaces']);
  });

  it('keeps settings visible and allows hiding the library', () => {
    const entries = normalizeActivityBarEntries([
      { id: 'library', visible: false },
      { id: 'settings', visible: false },
      { id: 'sync', visible: true },
    ]);
    expect(entries.find(entry => entry.id === 'library')?.visible).toBe(false);
    expect(entries.find(entry => entry.id === 'settings')?.visible).toBe(true);
  });

  it('reorders an entry to sit before another', () => {
    const entries = normalizeActivityBarEntries([
      { id: 'library', visible: true },
      { id: 'sync', visible: true },
      { id: 'keyboard', visible: true },
      { id: 'settings', visible: true },
    ]);
    expect(
      reorderActivityBarEntry(entries, 'settings', 'sync').map(
        entry => entry.id,
      ),
    ).toEqual(['library', 'settings', 'sync', 'keyboard', 'workspaces']);
  });

  it('places an entry at an index and no-ops when unchanged', () => {
    const entries = normalizeActivityBarEntries([
      { id: 'library', visible: true },
      { id: 'sync', visible: true },
      { id: 'keyboard', visible: true },
      { id: 'settings', visible: true },
    ]);
    expect(
      placeActivityBarEntry(entries, 'settings', 1).map(entry => entry.id),
    ).toEqual(['library', 'settings', 'sync', 'keyboard', 'workspaces']);
    expect(placeActivityBarEntry(entries, 'library', 0)).toBe(entries);
  });

  it('moves an entry without dropping the rest', () => {
    const entries = normalizeActivityBarEntries([
      { id: 'library', visible: true },
      { id: 'sync', visible: true },
      { id: 'settings', visible: false },
    ]);
    expect(
      moveActivityBarEntry(entries, 'sync', -1).map(entry => entry.id),
    ).toEqual(['sync', 'library', 'settings', 'keyboard', 'workspaces']);
  });

  it('picks the first visible view', () => {
    expect(
      firstVisibleActivityView([
        { id: 'sync', visible: true },
        { id: 'library', visible: true },
      ]),
    ).toBe('library');
    expect(
      firstVisibleActivityView(
        [
          { id: 'reader', visible: true },
          { id: 'library', visible: true },
        ],
        ['reader'],
      ),
    ).toBe('reader');
    expect(
      firstVisibleActivityView([{ id: 'sync', visible: true }]),
    ).toBeNull();
  });
});
