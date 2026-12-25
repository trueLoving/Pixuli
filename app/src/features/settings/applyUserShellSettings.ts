import type { AppShellSettings } from '@pixuli/core/settings';
import { useActivityBarStore } from '@/layouts/activityBarStore';
import { useThemeStore } from '@/features/theme/themeStore';
import i18n from '@/i18n';
import { clearLegacyAppShellStorage } from '@/features/settings/legacyAppShellStorage';
import { loadUserShellSettings } from '@/features/settings/userShellSettings';

/** 将已解析的壳设置灌入 i18n / theme / activityBar（不写盘） */
export function applyUserShellSettings(shell: AppShellSettings): void {
  if (i18n.language !== shell.language) {
    void i18n.changeLanguage(shell.language);
  }
  useThemeStore.getState().hydratePreference(shell.theme);
  useActivityBarStore.getState().hydrateEntries(shell.activityBar);
}

/** 启动：读用户层 settings → 应用壳三键，并清掉旧 localStorage 残留 */
export async function loadAndApplyUserShellSettings(): Promise<AppShellSettings> {
  clearLegacyAppShellStorage();
  const shell = await loadUserShellSettings();
  applyUserShellSettings(shell);
  return shell;
}
