import {
  APP_ACTIVITY_BAR_KEY,
  APP_LANGUAGE_KEY,
  APP_THEME_KEY,
  USER_SETTINGS_SCHEMA,
  USER_SETTINGS_SCHEMA_VERSION,
  type AppActivityBarEntry,
  type AppLanguage,
  type AppShellSettings,
  type AppTheme,
  type UserSettingsFile,
} from './types';
import { parseJsonc } from './jsonc';

const APP_LANGUAGES = new Set<string>(['zh-CN', 'en-US']);
const APP_THEMES = new Set<string>(['system', 'light', 'dark']);

export function emptyUserSettings(): UserSettingsFile {
  return {
    $schema: USER_SETTINGS_SCHEMA,
    schemaVersion: USER_SETTINGS_SCHEMA_VERSION,
  };
}

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && APP_LANGUAGES.has(value);
}

export function isAppTheme(value: unknown): value is AppTheme {
  return typeof value === 'string' && APP_THEMES.has(value);
}

/** 宽松解析语言（en* / zh*）；非法返回 null */
export function parseAppLanguage(raw: unknown): AppLanguage | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const value = raw.trim();
  if (isAppLanguage(value)) return value;
  if (value.toLowerCase().startsWith('en')) return 'en-US';
  if (value.toLowerCase().startsWith('zh')) return 'zh-CN';
  return null;
}

export function parseAppTheme(raw: unknown): AppTheme | null {
  return isAppTheme(raw) ? raw : null;
}

export function parseActivityBarEntries(
  raw: unknown,
): AppActivityBarEntry[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const out: AppActivityBarEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = (item as { id?: unknown }).id;
    const visible = (item as { visible?: unknown }).visible;
    if (typeof id !== 'string' || !id.trim()) continue;
    const key = id.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: key,
      visible: visible !== false,
    });
  }
  return out.length > 0 ? out : null;
}

/**
 * 解析扁平 settings（用户层或工作区层）。非法单键丢弃；未知键保留。
 * raw 为 null/非对象时返回空文件。
 */
export function parseUserSettings(raw: unknown): UserSettingsFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return emptyUserSettings();
  }
  const record = raw as Record<string, unknown>;
  const out: UserSettingsFile = emptyUserSettings();

  if (
    typeof record.schemaVersion === 'number' &&
    Number.isFinite(record.schemaVersion)
  ) {
    out.schemaVersion = record.schemaVersion;
  }

  for (const [key, value] of Object.entries(record)) {
    if (key === '$schema' || key === 'schemaVersion') continue;
    if (key === APP_LANGUAGE_KEY) {
      const language = parseAppLanguage(value);
      if (language) out[APP_LANGUAGE_KEY] = language;
      continue;
    }
    if (key === APP_THEME_KEY) {
      const theme = parseAppTheme(value);
      if (theme) out[APP_THEME_KEY] = theme;
      continue;
    }
    if (key === APP_ACTIVITY_BAR_KEY) {
      const activityBar = parseActivityBarEntries(value);
      if (activityBar) out[APP_ACTIVITY_BAR_KEY] = activityBar;
      continue;
    }
    out[key] = value;
  }

  return out;
}

export function parseUserSettingsText(text: string): UserSettingsFile {
  try {
    return parseUserSettings(parseJsonc(text));
  } catch {
    return emptyUserSettings();
  }
}

/** 从文件取出壳三键；缺省用 defaults（调用方提供完整默认） */
export function getAppShellSettings(
  file: UserSettingsFile,
  defaults: AppShellSettings,
): AppShellSettings {
  const language = parseAppLanguage(file[APP_LANGUAGE_KEY]);
  const theme = parseAppTheme(file[APP_THEME_KEY]);
  const activityBar = parseActivityBarEntries(file[APP_ACTIVITY_BAR_KEY]);
  return {
    language: language ?? defaults.language,
    theme: theme ?? defaults.theme,
    activityBar: activityBar ?? defaults.activityBar,
  };
}

export function patchAppShellSettings(
  file: UserSettingsFile,
  patch: Partial<AppShellSettings>,
): UserSettingsFile {
  const next: UserSettingsFile = {
    ...file,
    $schema: USER_SETTINGS_SCHEMA,
    schemaVersion:
      typeof file.schemaVersion === 'number' &&
      Number.isFinite(file.schemaVersion)
        ? file.schemaVersion
        : USER_SETTINGS_SCHEMA_VERSION,
  };

  if (patch.language !== undefined) {
    if (isAppLanguage(patch.language)) {
      next[APP_LANGUAGE_KEY] = patch.language;
    }
  }
  if (patch.theme !== undefined) {
    if (isAppTheme(patch.theme)) {
      next[APP_THEME_KEY] = patch.theme;
    }
  }
  if (patch.activityBar !== undefined) {
    const activityBar = parseActivityBarEntries(patch.activityBar);
    if (activityBar) {
      next[APP_ACTIVITY_BAR_KEY] = activityBar;
    }
  }

  return next;
}

export function stringifyUserSettings(file: UserSettingsFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}
