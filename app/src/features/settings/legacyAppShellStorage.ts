/** 壳三键已迁入用户层 settings 后，启动时清掉残留旧键。 */
export const LEGACY_APP_SHELL_STORAGE_KEYS = [
  'i18nextLng',
  'pixuli-theme',
  'pixuli.activity-bar.v1',
] as const;

export function clearLegacyAppShellStorage(): void {
  if (typeof localStorage === 'undefined') return;
  for (const key of LEGACY_APP_SHELL_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}
