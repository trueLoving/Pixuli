import { getPlatform } from '@/platforms/platform';
import {
  readMobileUserSettingsText,
  writeMobileUserSettingsText,
} from '@/platforms/mobile/mobileUserSettingsFs';

/** Web：浏览器内同构整份 JSON（非散落旧三键） */
export const WEB_USER_SETTINGS_KEY = 'pixuli.settings.v1';

export async function readUserSettingsText(): Promise<string | null> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.settingsAPI?.read) return null;
    const result = await window.settingsAPI.read();
    return result.text;
  }
  if (platform === 'mobile') {
    return readMobileUserSettingsText();
  }
  try {
    return localStorage.getItem(WEB_USER_SETTINGS_KEY);
  } catch {
    return null;
  }
}

export async function writeUserSettingsText(text: string): Promise<void> {
  const platform = getPlatform();
  if (platform === 'desktop') {
    if (!window.settingsAPI?.write) {
      throw new Error('settingsAPI.write is not available');
    }
    const result = await window.settingsAPI.write(text);
    if (!result.ok) {
      throw new Error(result.error ?? 'settings write failed');
    }
    return;
  }
  if (platform === 'mobile') {
    await writeMobileUserSettingsText(text);
    return;
  }
  try {
    localStorage.setItem(WEB_USER_SETTINGS_KEY, text);
  } catch (error) {
    console.warn('[settings] web write failed:', error);
  }
}
