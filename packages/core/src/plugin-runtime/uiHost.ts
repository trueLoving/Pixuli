import type { StorageProviderConfig } from '../plugins/types';
import type { PluginPlatform } from './app';
import type { PluginLocaleContribution } from './locales';

/** 预览 / 缩略图 / 编辑 / 处理匹配输入（kind 为字符串以免 core 依赖 AssetKind） */
export type PluginUiMatchInput = {
  name: string;
  mimeType?: string;
  kind?: string;
};

export type PluginUiPlacement = 'modal' | 'panel' | 'fullscreen';

/**
 * Kind UI 可用的宿主工作区能力。
 * - editor：`readFile` / `writeFile` 原地改原路径内容。
 * - process：`readAssetBytes` + `saveProcessedAsset` 产出旁路新文件。
 */
export type PluginKindCapabilities = {
  /** editor：读本机原文件 */
  readFile?: (path: string) => Promise<Uint8Array>;
  /** editor：原地写回原路径；不自动 push */
  writeFile?: (path: string, data: Uint8Array) => Promise<void>;
  isLocalAvailable?: () => boolean;
  /** process：按资源读字节（本机优先，否则 fetch url） */
  readAssetBytes?: (asset: {
    name: string;
    type?: string;
    url?: string;
    localPath?: string;
  }) => Promise<Uint8Array>;
  /** process：旁路写回新文件；仅本机，不入同步队列，不覆盖原件 */
  saveProcessedAsset?: (input: {
    source: {
      name: string;
      type?: string;
      url?: string;
      localPath?: string;
    };
    fileName: string;
    data: Uint8Array;
    mimeType: string;
    width?: number;
    height?: number;
  }) => Promise<{ path: string }>;
};

/**
 * 宿主 UI 贡献面。component / render 为 unknown，避免 core 依赖 React；
 * 官方插件 contribute* 与 app uiRegistry 负责具体类型。
 */
export interface PluginUiHost {
  registerPreview(contribution: {
    id: string;
    priority?: number;
    match: (input: PluginUiMatchInput) => boolean;
    component: unknown;
  }): void;
  registerThumbnail(contribution: {
    id: string;
    priority?: number;
    match: (input: PluginUiMatchInput) => boolean;
    capture: (url: string) => Promise<string | null>;
  }): void;
  registerEditor(contribution: {
    id: string;
    priority?: number;
    match: (input: PluginUiMatchInput) => boolean;
    component: unknown;
    placement?: PluginUiPlacement;
    labelKey?: string;
    /** 入口按钮 title / hint i18n key */
    titleKey?: string;
    /** 入口按钮图标（App 侧 Lucide / ReactNode） */
    icon?: unknown;
    /** 保存成功 toast i18n key */
    savedMessageKey?: string;
  }): void;
  registerProcess(contribution: {
    id: string;
    priority?: number;
    match: (input: PluginUiMatchInput) => boolean;
    component: unknown;
    placement?: PluginUiPlacement;
    labelKey?: string;
    titleKey?: string;
    /** 入口按钮图标（App 侧 Lucide / ReactNode） */
    icon?: unknown;
    /** onApplied 后 App 壳 toast 用的词条 */
    resultKeys?: {
      success: string;
      partial: string;
      failed: string;
      /** 无产出且有失败项时（如裁剪失败） */
      emptyFailed?: string;
    };
  }): void;
  /**
   * Kind 类型操作入口：插件自行决定按钮数量、文案、图标与打开的面板。
   * App 壳只按 match 列出并打开；不写死「处理 / 编辑正文」槽位。
   * panel 告知宿主如何接线（editor=原地写回；process=旁路产物）。
   */
  registerKindAction(contribution: {
    id: string;
    match: (input: PluginUiMatchInput) => boolean;
    labelKey: string;
    titleKey?: string;
    icon?: unknown;
    order?: number;
    /** 单选 / 多选 / 两者；缺省 single */
    selection?: 'single' | 'multiple' | 'both';
    panel: 'editor' | 'process';
    component: unknown;
    placement?: PluginUiPlacement;
    savedMessageKey?: string;
    resultKeys?: {
      success: string;
      partial: string;
      failed: string;
      emptyFailed?: string;
    };
  }): void;
  registerConnectionFields(contribution: {
    pluginId: string;
    labelPrefix?: string;
    isConfigComplete?: (config: StorageProviderConfig) => boolean;
    component: unknown;
  }): void;
  registerSourceIcon(contribution: { pluginId: string; render: unknown }): void;
  /**
   * Feature：设置侧栏分区（component 为 unknown，App 侧 React 组件）。
   * id 建议 `pluginId` 或 `pluginId.section`。
   */
  registerSettingsSection(contribution: {
    id: string;
    pluginId: string;
    labelKey: string;
    order?: number;
    /** i18n 分组 key；缺省由 App 归入扩展分组 */
    groupKey?: string;
    /** 限制平台；缺省全端 */
    platforms?: PluginPlatform[];
    /** Lucide 名或 App 可识别的图标键；亦可直接传 ReactNode（App 侧） */
    icon?: unknown;
    component: unknown;
  }): void;
  /**
   * Feature：命令 / 工具栏动作（App 按 placements 挂载）。
   */
  registerCommand(contribution: {
    id: string;
    pluginId: string;
    labelKey: string;
    placements?: Array<'toolbar' | 'commandPalette'>;
    /** 限制平台；缺省全端 */
    platforms?: PluginPlatform[];
    run: () => void | Promise<void>;
  }): void;
  /**
   * Feature：根级挂载（如导入弹层 Host）；App 统一渲染，不按 pluginId 特判。
   */
  registerOverlay(contribution: {
    id: string;
    pluginId: string;
    platforms?: PluginPlatform[];
    component: unknown;
  }): void;
  /**
   * 活动栏视图。壳负责图标、排序和显隐；选中后主区域只渲染 component。
   * icon / component 为 unknown，避免 core 依赖 React。
   */
  registerActivityView(contribution: {
    id: string;
    pluginId: string;
    labelKey: string;
    /** 越小越靠前；仅在活动栏里还没有这项时用于追加 */
    order?: number;
    icon?: unknown;
    component: unknown;
  }): void;
  unregisterActivityView(id: string): boolean;
  /**
   * 注册插件自有语言包（按 pluginId 嵌到 `plugin.<id>.*`）。
   * App i18n 负责合并；卸载时 unregisterLocales。
   */
  registerLocales(contribution: PluginLocaleContribution): void;
  unregisterPreview(id: string): boolean;
  unregisterThumbnail(id: string): boolean;
  unregisterEditor(id: string): boolean;
  unregisterProcess(id: string): boolean;
  unregisterKindAction(id: string): boolean;
  unregisterConnectionFields(pluginId: string): boolean;
  unregisterSourceIcon(pluginId: string): boolean;
  unregisterSettingsSection(id: string): boolean;
  unregisterCommand(id: string): boolean;
  unregisterOverlay(id: string): boolean;
  unregisterLocales(pluginId: string): boolean;
  getKindCapabilities(): PluginKindCapabilities;
}

/** 测试与无 UI 宿主用的空实现 */
export function createEmptyPluginUiHost(
  caps: PluginKindCapabilities = {},
): PluginUiHost {
  return {
    registerPreview() {},
    registerThumbnail() {},
    registerEditor() {},
    registerProcess() {},
    registerKindAction() {},
    registerConnectionFields() {},
    registerSourceIcon() {},
    registerSettingsSection() {},
    registerCommand() {},
    registerOverlay() {},
    registerActivityView() {},
    registerLocales() {},
    unregisterPreview() {
      return false;
    },
    unregisterThumbnail() {
      return false;
    },
    unregisterEditor() {
      return false;
    },
    unregisterProcess() {
      return false;
    },
    unregisterKindAction() {
      return false;
    },
    unregisterConnectionFields() {
      return false;
    },
    unregisterSourceIcon() {
      return false;
    },
    unregisterSettingsSection() {
      return false;
    },
    unregisterCommand() {
      return false;
    },
    unregisterOverlay() {
      return false;
    },
    unregisterActivityView() {
      return false;
    },
    unregisterLocales() {
      return false;
    },
    getKindCapabilities() {
      return caps;
    },
  };
}
