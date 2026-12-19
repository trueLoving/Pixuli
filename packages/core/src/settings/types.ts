/** 用户层 / 工作区层 settings.json 共用格式（扁平点分键） */

export const USER_SETTINGS_SCHEMA = 'pixuli-settings' as const;
export const USER_SETTINGS_SCHEMA_VERSION = 1 as const;

export type AppLanguage = 'zh-CN' | 'en-US';
export type AppTheme = 'system' | 'light' | 'dark';

export interface AppActivityBarEntry {
  id: string;
  visible: boolean;
}

export interface AppShellSettings {
  language: AppLanguage;
  theme: AppTheme;
  activityBar: AppActivityBarEntry[];
}

/** 盘面 / 同构 JSON：元数据 + 扁平设置键 */
export type UserSettingsFile = {
  $schema?: typeof USER_SETTINGS_SCHEMA;
  schemaVersion: number;
} & Record<string, unknown>;

/** 用户层与工作区层同一盘面格式 */
export type SettingsFile = UserSettingsFile;

/** 设置键可写层：application / machine 仅用户；workspace 可被工作区覆盖 */
export type SettingsScope = 'application' | 'machine' | 'workspace';

export type SettingsLayer = 'user' | 'workspace';

export const APP_LANGUAGE_KEY = 'app.language' as const;
export const APP_THEME_KEY = 'app.theme' as const;
export const APP_ACTIVITY_BAR_KEY = 'app.activityBar' as const;
