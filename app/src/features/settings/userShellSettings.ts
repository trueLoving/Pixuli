import {
  applyJsoncObject,
  emptyUserSettings,
  getAppShellSettings,
  parseAppLanguage,
  parseUserSettingsText,
  patchAppShellSettings,
  patchSettingsFile,
  type SettingScopeResolver,
  type AppLanguage,
  type AppShellSettings,
  type AppTheme,
  type UserSettingsFile,
} from '@pixuli/core/settings';
import {
  defaultActivityBarEntries,
  normalizeActivityBarEntries,
  type ActivityBarEntry,
} from '@/layouts/activityBarPrefs';
import {
  readUserSettingsText,
  writeUserSettingsText,
} from '@/features/settings/userSettingsIo';
import { setBootLocale, detectNavigatorLocale } from '@/i18n/brandCopy';

let cached: UserSettingsFile = emptyUserSettings();
/** 用户层文件原文，写入时保留其中的注释和格式 */
let cachedText: string | null = null;
let persistQueue: Promise<void> = Promise.resolve();
let changeListener: (() => void) | null = null;

export function setUserSettingsChangeListener(
  listener: (() => void) | null,
): void {
  changeListener = listener;
}

function notifyUserSettingsChanged(): void {
  changeListener?.();
}

function defaultShell(): AppShellSettings {
  return {
    language: detectNavigatorLocale(),
    theme: 'system',
    activityBar: defaultActivityBarEntries(),
  };
}

export function getCachedUserSettingsFile(): UserSettingsFile {
  return cached;
}

export function readCachedAppShell(): AppShellSettings {
  const shell = getAppShellSettings(cached, defaultShell());
  return {
    ...shell,
    activityBar: normalizeActivityBarEntries(shell.activityBar),
  };
}

function enqueuePersist(): void {
  const snapshot = cached;
  const text = applyJsoncObject(cachedText, snapshot);
  cachedText = text;
  persistQueue = persistQueue
    .then(() => writeUserSettingsText(text))
    .catch(error => {
      console.warn('[settings] persist failed:', error);
    });
}

/** 同步改缓存并异步落盘（供 theme / activityBar / language 写入） */
export function patchAppShell(patch: Partial<AppShellSettings>): void {
  const nextPatch: Partial<AppShellSettings> = { ...patch };
  if (patch.activityBar) {
    nextPatch.activityBar = normalizeActivityBarEntries(patch.activityBar);
  }
  cached = patchAppShellSettings(cached, nextPatch);
  enqueuePersist();
  notifyUserSettingsChanged();
}

/** 写用户层任意设置键（插件 application / machine 级设置）；undefined 删除 */
export function patchUserSettings(
  patch: Record<string, unknown>,
  scopeOf?: SettingScopeResolver,
): void {
  cached = patchSettingsFile(cached, patch, 'user', scopeOf);
  enqueuePersist();
  notifyUserSettingsChanged();
}

export function setAppLanguage(language: AppLanguage): void {
  patchAppShell({ language });
  setBootLocale(language);
}

export function setAppTheme(theme: AppTheme): void {
  patchAppShell({ theme });
}

export function setAppActivityBar(activityBar: ActivityBarEntry[]): void {
  patchAppShell({ activityBar });
}

/**
 * 启动时加载用户层 settings，返回归一化后的壳三键。
 * 不做旧 localStorage 键迁移。
 */
export async function loadUserShellSettings(): Promise<AppShellSettings> {
  const text = await readUserSettingsText();
  cachedText = text;
  cached = text ? parseUserSettingsText(text) : emptyUserSettings();
  const shell = readCachedAppShell();
  setBootLocale(shell.language);
  notifyUserSettingsChanged();
  return shell;
}

export function resolveLanguageOrDefault(raw: string | undefined): AppLanguage {
  return parseAppLanguage(raw) ?? detectNavigatorLocale();
}
