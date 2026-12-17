import { describe, expect, it } from 'vitest';
import { resolveSyncViewBackAction } from '../syncPanelNavigation';

describe('resolveSyncViewBackAction', () => {
  it('returns backToChoose from preview when not syncing', () => {
    expect(resolveSyncViewBackAction('preview', false)).toBe('backToChoose');
    expect(resolveSyncViewBackAction('preview', true)).toBe('closePanel');
  });

  it('dismisses result regardless of syncing', () => {
    expect(resolveSyncViewBackAction('result', false)).toBe('dismissResult');
    expect(resolveSyncViewBackAction('result', true)).toBe('dismissResult');
  });

  it('closes modal only while running', () => {
    expect(resolveSyncViewBackAction('running', true)).toBe('closeModalOnly');
  });

  it('closes panel from choose', () => {
    expect(resolveSyncViewBackAction('choose', false)).toBe('closePanel');
  });
});
