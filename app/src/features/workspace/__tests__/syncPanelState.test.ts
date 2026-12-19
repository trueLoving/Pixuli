import { describe, expect, it } from 'vitest';
import {
  createEmptySyncPanelState,
  resolveSyncRunPullMode,
} from '../syncPanelState';

describe('createEmptySyncPanelState', () => {
  it('returns a choose-step empty panel', () => {
    expect(createEmptySyncPanelState()).toEqual({
      step: 'choose',
      direction: null,
      preview: null,
      previewLoading: false,
      previewError: null,
      outcome: null,
      pullMode: 'lazy',
    });
  });
});

describe('resolveSyncRunPullMode', () => {
  it('keeps the preview choice instead of falling back to lazy', () => {
    expect(resolveSyncRunPullMode({ pullMode: 'all-dirty' }, 'lazy')).toBe(
      'all-dirty',
    );
    expect(resolveSyncRunPullMode({ pullMode: 'lazy' }, 'all-dirty')).toBe(
      'lazy',
    );
  });

  it('uses the fallback when the panel has no pullMode', () => {
    expect(resolveSyncRunPullMode(null, 'all-dirty')).toBe('all-dirty');
    expect(resolveSyncRunPullMode({}, 'lazy')).toBe('lazy');
  });
});
