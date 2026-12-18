/** 用户层 settings.json（扁平点分键）；首期仅消费 app.* 壳三键 */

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

export const APP_LANGUAGE_KEY = 'app.language' as const;
export const APP_THEME_KEY = 'app.theme' as const;
export const APP_ACTIVITY_BAR_KEY = 'app.activityBar' as const;
