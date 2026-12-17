import { describe, expect, it } from 'vitest';
import {
  activityViewIndexFromFunctionKey,
  pickActivityItemAtIndex,
} from '../activityBarHotkeys';

describe('activityBarHotkeys', () => {
  it('maps F1–F12 to zero-based indices', () => {
    expect(activityViewIndexFromFunctionKey('F1')).toBe(0);
    expect(activityViewIndexFromFunctionKey('F2')).toBe(1);
    expect(activityViewIndexFromFunctionKey('F12')).toBe(11);
    expect(activityViewIndexFromFunctionKey('F13')).toBeNull();
    expect(activityViewIndexFromFunctionKey('f1')).toBeNull();
    expect(activityViewIndexFromFunctionKey('1')).toBeNull();
  });

  it('picks item by index or undefined when out of range', () => {
    const items = ['library', 'sync', 'settings'];
    expect(pickActivityItemAtIndex(items, 0)).toBe('library');
    expect(pickActivityItemAtIndex(items, 2)).toBe('settings');
    expect(pickActivityItemAtIndex(items, 3)).toBeUndefined();
    expect(pickActivityItemAtIndex(items, -1)).toBeUndefined();
  });
});
