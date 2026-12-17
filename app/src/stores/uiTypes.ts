/** 壳层 UI 共用类型（stores 不依赖 features） */

/** 内置设置分区；Feature 插件贡献的 id 亦作为 SettingsSection 使用 */
export type BuiltinSettingsSection =
  | 'language'
  | 'appearance'
  | 'version'
  | 'plugins'
  | 'userConfig'
  | 'sync';

export type SettingsSection = BuiltinSettingsSection | (string & {});

export type ConnectionPurpose = 'backup' | 'defaultSync' | 'publishChannel';

/** 编辑源时快照的仓库连接字段（与 storage 包解耦） */
export type EditingSourceRepoConfig = {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  path: string;
  private?: boolean;
};
