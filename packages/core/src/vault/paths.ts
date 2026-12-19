/** 工作区内约定路径（相对 workspace 根） */
export const WORKSPACE_PATHS = {
  config: '.pixuli/config.json',
  index: '.pixuli/index.json',
  access: '.pixuli/access.json',
  syncState: '.pixuli/sync/state.json',
  syncQueue: '.pixuli/sync/queue.jsonl',
  syncConflicts: '.pixuli/sync/conflicts.json',
  /** 工作区层设置（永不同步，D2.15 / D3）；含 `sync.ignorePatterns` */
  settings: '.pixuli/settings.json',
  /** 本工作区启用的第三方插件（D2.14） */
  plugins: '.pixuli/plugins.json',
  /** 第三方插件配置目录：`<pluginDataDir>/<id>/data.json` */
  pluginDataDir: '.pixuli/plugins',
  trashDir: '.pixuli/trash',
  imagesDir: 'images',
  /** 显式空文件夹列表（相对路径），用于树中显示无文件目录 */
  folders: '.pixuli/folders.json',
  /** 最近一次同步成功后的本地检查点（永不同步） */
  checkpointLatest: '.pixuli/checkpoints/latest',
  checkpointLatestMeta: '.pixuli/checkpoints/latest/meta.json',
  checkpointLatestIndex: '.pixuli/checkpoints/latest/index.json',
  checkpointLatestFiles: '.pixuli/checkpoints/latest/files',
} as const;

export const WORKSPACE_SCHEMA_VERSION = 1;
