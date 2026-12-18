import { setAppTheme } from '@/features/settings/userShellSettings';

export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_COLOR_LIGHT = '#7c6cf0';
const THEME_COLOR_DARK = '#1e1b4b';

export function isThemePreference(
  value: string | null,
): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** @deprecated 壳主题以用户 settings 为准；保留签名供测试兼容时可删 */
export const THEME_STORAGE_KEY = 'pixuli-theme';

export function readThemePreference(): ThemePreference {
  return 'system';
}

export function writeThemePreference(preference: ThemePreference) {
  setAppTheme(preference);
}

export function resolveDark(
  preference: ThemePreference,
  systemDark: boolean,
): boolean {
  if (preference === 'dark') return true;
  if (preference === 'light') return false;
  return systemDark;
}

export function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function applyResolvedTheme(dark: boolean) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', dark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
  }
}

export function applyThemePreference(preference: ThemePreference) {
  applyResolvedTheme(resolveDark(preference, systemPrefersDark()));
}
