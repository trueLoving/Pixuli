export {
  APP_ACTIVITY_BAR_KEY,
  APP_LANGUAGE_KEY,
  APP_THEME_KEY,
  USER_SETTINGS_SCHEMA,
  USER_SETTINGS_SCHEMA_VERSION,
  type AppActivityBarEntry,
  type AppLanguage,
  type AppShellSettings,
  type AppTheme,
  type SettingsFile,
  type SettingsLayer,
  type SettingsScope,
  type UserSettingsFile,
} from './types';
export {
  emptyUserSettings,
  getAppShellSettings,
  isAppLanguage,
  isAppTheme,
  parseActivityBarEntries,
  parseAppLanguage,
  parseAppTheme,
  parseUserSettings,
  parseUserSettingsText,
  patchAppShellSettings,
  stringifyUserSettings,
} from './userSettings';
export { applyJsoncObject, parseJsonc, stripJsonc } from './jsonc';
export {
  canWriteSettingToLayer,
  inferSettingScope,
  isSettingsMetaKey,
  patchSettingsFile,
  sanitizeSettingsFile,
  sanitizeWorkspaceSettings,
  type SettingScopeResolver,
} from './scope';
export {
  SettingsSchemaRegistry,
  parsePluginSettingValue,
  resolvePluginSettingValue,
  type PluginSettingDefinition,
  type PluginSettingParseResult,
  type PluginSettingReadResult,
  type PluginSettingType,
  type PluginSettingValue,
  type SettingsLayersView,
} from './pluginSchema';
export {
  getSetting,
  mergeSettingsLayers,
  type MergeSettingsLayersInput,
} from './merge';
