import type { KindPluginRegistry } from '../kinds/types';
import type { StoragePluginRegistry } from '../plugins/types';
import type { PluginAppApi, PluginPlatform } from './app';
import type { PluginEventBus } from './events';
import type { PluginHostApi } from './host';
import type { PluginUiHost } from './uiHost';

export type PluginOrigin = 'builtin' | 'external';

/** storage / kind 已有；feature = 设置区、命令、host 服务等增强面 */
export type PluginCapabilityKind = 'storage' | 'kind' | 'feature';

/** 统一运行时清单（与 Storage/Kind 具体 manifest 正交） */
export interface RuntimePluginManifest {
  id: string;
  name: string;
  version: string;
  origin: PluginOrigin;
  capabilities: PluginCapabilityKind[];
  /**
   * 首次写入状态仓时的默认启用态；缺省 true。
   * 已有持久化记录时不覆盖（见 PluginStateStore）。
   */
  defaultEnabled?: boolean;
  /**
   * 插件可运行的平台；缺省或空 = 全平台。
   * Runtime 在非声明平台上不 load（由插件自声明，非 App 特判）。
   */
  platforms?: PluginPlatform[];
  minAppVersion?: string;
}

/** 宿主注入的窄 API */
export interface PluginApi {
  storage: StoragePluginRegistry;
  kinds: KindPluginRegistry;
  ui: PluginUiHost;
  /** Feature：应用事件订阅（如 assets:mutated） */
  events: PluginEventBus;
  /** Feature：本机/平台服务注册（如 LAN Host）；由 App 实现调度 */
  host: PluginHostApi;
  /** App 壳能力（toast / 工作区 / 平台）；由 App 注入 */
  app: PluginAppApi;
}

/**
 * 创建 Runtime 时的 API 输入；events / host / app 可省略（Runtime 补默认实现）。
 */
export type PluginApiInput = {
  storage: StoragePluginRegistry;
  kinds: KindPluginRegistry;
  ui: PluginUiHost;
  events?: PluginEventBus;
  host?: PluginHostApi;
  app?: PluginAppApi;
  /** 当前宿主平台；缺省取 app.getPlatform()，再缺省不按平台过滤 */
  platform?: PluginPlatform;
};

export interface RuntimePlugin {
  readonly manifest: RuntimePluginManifest;
  onload(api: PluginApi): void | Promise<void>;
  onunload?(): void | Promise<void>;
}

export type RuntimePluginFactory = () => RuntimePlugin;

export interface PluginStateRecord {
  id: string;
  enabled: boolean;
  origin: PluginOrigin;
  version: string;
}

export interface PluginLoadResult {
  id: string;
  ok: boolean;
  error?: string;
}

export interface PluginStateStore {
  get(id: string): PluginStateRecord | undefined;
  list(): PluginStateRecord[];
  set(record: PluginStateRecord): void | Promise<void>;
  /** 卸载 external 时移除持久化状态；无记录时为 no-op */
  delete(id: string): void | Promise<void>;
}

export interface PluginRuntime {
  /** 当前注入的 PluginApi（含 events / host） */
  readonly api: PluginApi;
  registerBuiltin(factory: RuntimePluginFactory): void;
  /** 第三方 / 磁盘加载插件；state.origin 固定为 external */
  registerExternal(factory: RuntimePluginFactory): void;
  /**
   * 卸载已注册的 external：先 onunload，再移除 factory / state。
   * builtin 不可调用。磁盘文件由宿主另行删除。
   */
  unregisterExternal(id: string): Promise<void>;
  /** 异步启动（支持 onload 返回 Promise） */
  start(): Promise<PluginLoadResult[]>;
  /**
   * 同步启动：onload 若返回 thenable 则记为失败。
   * 供 app 模块初始化与测试在同一 tick 内读到 registry。
   */
  startSync(): PluginLoadResult[];
  load(id: string): Promise<PluginLoadResult>;
  unload(id: string): Promise<void>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  /**
   * 仅改持久化启用态，不 load/unload。
   * 供 start 之前的迁移（如 defaultEnabled:false 与已有源）。
   */
  seedEnabled(id: string, enabled: boolean): void;
  listStates(): PluginStateRecord[];
  getLoadedIds(): string[];
  getManifest(id: string): RuntimePluginManifest | undefined;
}
