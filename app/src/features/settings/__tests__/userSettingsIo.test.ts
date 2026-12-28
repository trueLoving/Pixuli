import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/platforms/platform', () => ({
  getPlatform: () => 'web' as const,
}));

describe('userSettingsIo web', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('round-trips settings JSON under pixuli.settings.v1', async () => {
    const {
      readUserSettingsText,
      writeUserSettingsText,
      WEB_USER_SETTINGS_KEY,
    } = await import('../userSettingsIo');
    const payload = '{\n  "schemaVersion": 1,\n  "app.theme": "dark"\n}\n';
    await writeUserSettingsText(payload);
    expect(localStorage.getItem(WEB_USER_SETTINGS_KEY)).toBe(payload);
    expect(await readUserSettingsText()).toBe(payload);
  });
});
