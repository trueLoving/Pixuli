/** 内置设置分区；Feature 插件贡献的 id 亦作为 SettingsSection 使用 */
export type BuiltinSettingsSection =
  | 'language'
  | 'appearance'
  | 'version'
  | 'plugins'
  | 'keyboard'
  | 'userConfig'
  | 'sync'
  | 'checkpoint';

export type SettingsSection = BuiltinSettingsSection | (string & {});
