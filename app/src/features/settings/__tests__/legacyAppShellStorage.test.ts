import { describe, expect, it } from 'vitest';
import {
  LEGACY_APP_SHELL_STORAGE_KEYS,
  clearLegacyAppShellStorage,
} from '../legacyAppShellStorage';

describe('clearLegacyAppShellStorage', () => {
  it('removes leftover language, theme, and activity-bar keys', () => {
    localStorage.setItem('i18nextLng', 'en-US');
    localStorage.setItem('pixuli-theme', 'dark');
    localStorage.setItem('pixuli.activity-bar.v1', '[]');
    localStorage.setItem('pixuli.settings.v1', '{"app.theme":"dark"}');

    clearLegacyAppShellStorage();

    for (const key of LEGACY_APP_SHELL_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('pixuli.settings.v1')).toBe(
      '{"app.theme":"dark"}',
    );
  });
});
