import { describe, expect, it } from 'vitest';
import { createEmptySyncPanelState } from '../syncPanelState';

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
