import type { ComponentType, ReactNode } from 'react';
import type {
  StorageProviderConfig,
  StorageProviderDiscovery,
} from '@pixuli/core/plugins';
import type { PluginPlatform } from '@pixuli/core/plugin-runtime';
import type { AssetItem, AssetKind } from '@pixuli/core/types';
import { isBuiltinActivityBarId } from '@/layouts/activityBarPrefs';

/** 预览 / 缩略图 / 编辑 / 处理匹配输入（含 getAssetKind 过渡回退） */
export type KindUiMatchInput = {
  name: string;
  mimeType?: string;
  kind?: AssetKind;
};

export type KindUiPlacement = 'modal' | 'panel' | 'fullscreen';

export type KindProcessedAssetInput = {
  source: AssetItem;
  fileName: string;
  data: Uint8Array;
  mimeType: string;
  width?: number;
  height?: number;
};

export type KindWorkspaceIO = {
  readFile: (path: string) => Promise<Uint8Array>;
  writeFile: (path: string, data: Uint8Array) => Promise<void>;
  isLocalAvailable: () => boolean;
  readAssetBytes: (asset: AssetItem) => Promise<Uint8Array>;
  saveProcessedAsset: (
    input: KindProcessedAssetInput,
  ) => Promise<{ path: string }>;
};

export type KindPreviewProps = {
  asset: AssetItem;
  src: string | null;
  localPath?: string | null;
  variant: 'inspector' | 'modal';
  t: (key: string) => string;
};

export type KindPreviewContribution = {
  id: string;
  match: (input: KindUiMatchInput) => boolean;
  component: ComponentType<KindPreviewProps>;
  /** 越大越优先；默认 0 */
  priority?: number;
};

export type KindThumbnailContribution = {
  id: string;
  match: (input: KindUiMatchInput) => boolean;
  capture: (url: string) => Promise<string | null>;
  priority?: number;
};

/**
 * 内容编辑（如 Markdown / txt）：改原文件内容本身。
 * 保存用 workspace.writeFile 写回原路径，不产生新文件。
 * registerEditor 同时登记一条 KindAction（壳层入口）。
 */
export type KindEditorProps = {
  asset: AssetItem;
  src: string | null;
  localPath?: string | null;
  workspace: KindWorkspaceIO;
  t: (key: string) => string;
  onClose: () => void;
  onSaved?: (result: { path: string }) => void;
};

export type KindEditorContribution = {
  id: string;
  match: (input: KindUiMatchInput) => boolean;
  component: ComponentType<KindEditorProps>;
  placement?: KindUiPlacement;
  priority?: number;
  /** 入口按钮 i18n key */
  labelKey?: string;
  /** 入口按钮 title / hint i18n key */
  titleKey?: string;
  /** 入口按钮图标（Lucide 组件） */
  icon?: ComponentType<{ size?: number; className?: string }>;
  /** 保存成功 toast i18n key */
  savedMessageKey?: string;
};

/**
 * 文件变换（如图片裁剪/压缩/转换）：针对文件本体，产物为新文件。
 * 经 workspace.saveProcessedAsset 旁路写回；可单选或多选。
 * registerProcess 同时登记一条 KindAction（壳层入口）。
 */
export type KindProcessProps = {
  assets: AssetItem[];
  workspace: KindWorkspaceIO;
  t: (key: string) => string;
  onClose: () => void;
  onApplied?: (result: { paths: string[]; failed?: string[] }) => void;
};

export type KindProcessContribution = {
  id: string;
  match: (input: KindUiMatchInput) => boolean;
  component: ComponentType<KindProcessProps>;
  placement?: KindUiPlacement;
  priority?: number;
  labelKey?: string;
  titleKey?: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  resultKeys?: {
    success: string;
    partial: string;
    failed: string;
    emptyFailed?: string;
  };
};

/** 壳层类型操作入口：数量 / 文案 / 图标由插件决定 */
export type KindActionSelection = 'single' | 'multiple' | 'both';
export type KindActionPanel = 'editor' | 'process';

export type KindActionContribution = {
  id: string;
  match: (input: KindUiMatchInput) => boolean;
  labelKey: string;
  titleKey?: string;
  icon?: ComponentType<{ size?: number; className?: string }>;
  order?: number;
  selection?: KindActionSelection;
  panel: KindActionPanel;
  component: ComponentType<KindEditorProps> | ComponentType<KindProcessProps>;
  placement?: KindUiPlacement;
  savedMessageKey?: string;
  resultKeys?: KindProcessContribution['resultKeys'];
};

export type StorageConnectionFieldsProps = {
  pluginId: string;
  labelPrefix: string;
  /** 不透明配置；具体字段由插件 UI 解释 */
  config: StorageProviderConfig;
  onChange: (config: StorageProviderConfig) => void;
  t: (key: string) => string;
  classes: Record<string, string>;
  discovery?: StorageProviderDiscovery;
  resolveDiscovery?: () => StorageProviderDiscovery;
  section: 'auth' | 'location';
  onValidatedChange?: (ok: boolean) => void;
};

export type StorageConnectionFieldsContribution = {
  pluginId: string;
  component: ComponentType<StorageConnectionFieldsProps>;
  /** i18n 前缀，缺省 `plugin.${pluginId}.config` */
  labelPrefix?: string;
  /** 位置步骤是否可继续；缺省则无法进入 done */
  isConfigComplete?: (config: StorageProviderConfig) => boolean;
};

export type StorageSourceIconContribution = {
  pluginId: string;
  render: (size?: number) => ReactNode;
};

/** Feature：设置侧栏分区 */
export type FeatureSettingsSectionContribution = {
  id: string;
  pluginId: string;
  labelKey: string;
  order?: number;
  groupKey?: string;
  platforms?: PluginPlatform[];
  icon?: ReactNode;
  component: ComponentType<{ t: (key: string) => string }>;
};

/** Feature：命令 / 工具栏 */
export type FeatureCommandContribution = {
  id: string;
  pluginId: string;
  labelKey: string;
  placements?: Array<'toolbar' | 'commandPalette'>;
  platforms?: PluginPlatform[];
  run: () => void | Promise<void>;
};

/** Feature：活动栏视图。选中后主区域只渲染 component。 */
export type ActivityViewProps = {
  t: (key: string, options?: Record<string, unknown>) => string;
};

export type ActivityViewContribution = {
  id: string;
  pluginId: string;
  labelKey: string;
  order?: number;
  icon?: ReactNode;
  component: ComponentType<ActivityViewProps>;
};

/** Feature：根级 Overlay（导入 Host 等） */
export type FeatureOverlayContribution = {
  id: string;
  pluginId: string;
  platforms?: PluginPlatform[];
  component: ComponentType;
};

export interface UiContributionRegistry {
  registerPreview(contribution: KindPreviewContribution): void;
  registerThumbnail(contribution: KindThumbnailContribution): void;
  registerEditor(contribution: KindEditorContribution): void;
  registerProcess(contribution: KindProcessContribution): void;
  registerKindAction(contribution: KindActionContribution): void;
  registerConnectionFields(
    contribution: StorageConnectionFieldsContribution,
  ): void;
  registerSourceIcon(contribution: StorageSourceIconContribution): void;
  registerSettingsSection(
    contribution: FeatureSettingsSectionContribution,
  ): void;
  registerCommand(contribution: FeatureCommandContribution): void;
  registerOverlay(contribution: FeatureOverlayContribution): void;
  registerActivityView(contribution: ActivityViewContribution): void;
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
  unregisterActivityView(id: string): boolean;
  resolvePreview(input: KindUiMatchInput): KindPreviewContribution | undefined;
  resolveThumbnail(
    input: KindUiMatchInput,
  ): KindThumbnailContribution | undefined;
  getKindAction(id: string): KindActionContribution | undefined;
  listKindActions(
    input: KindUiMatchInput,
    selection: 'single' | 'multiple',
  ): KindActionContribution[];
  resolveEditor(input: KindUiMatchInput): KindEditorContribution | undefined;
  resolveProcess(input: KindUiMatchInput): KindProcessContribution | undefined;
  resolveConnectionFields(
    pluginId: string,
  ): StorageConnectionFieldsContribution | undefined;
  resolveSourceIcon(
    pluginId: string,
  ): StorageSourceIconContribution | undefined;
  resolveSettingsSection(
    id: string,
  ): FeatureSettingsSectionContribution | undefined;
  listConnectionPluginIds(): string[];
  listSettingsSections(): FeatureSettingsSectionContribution[];
  listCommands(): FeatureCommandContribution[];
  listOverlays(): FeatureOverlayContribution[];
  listActivityViews(): readonly ActivityViewContribution[];
  subscribeActivityViews(listener: () => void): () => void;
}

function pickBest<T extends { priority?: number; id: string }>(
  items: T[],
  match: (item: T) => boolean,
): T | undefined {
  const hits = items.filter(match);
  if (hits.length === 0) return undefined;
  hits.sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id),
  );
  return hits[0];
}

function upsertById<T extends { id: string }>(list: T[], item: T): void {
  const idx = list.findIndex(c => c.id === item.id);
  if (idx >= 0) list.splice(idx, 1);
  list.push(item);
}

function removeById<T extends { id: string }>(list: T[], id: string): boolean {
  const idx = list.findIndex(c => c.id === id);
  if (idx < 0) return false;
  list.splice(idx, 1);
  return true;
}

export class DefaultUiContributionRegistry implements UiContributionRegistry {
  private readonly previews: KindPreviewContribution[] = [];
  private readonly thumbnails: KindThumbnailContribution[] = [];
  private readonly editors: KindEditorContribution[] = [];
  private readonly processes: KindProcessContribution[] = [];
  private readonly kindActions: KindActionContribution[] = [];
  private readonly connectionFields = new Map<
    string,
    StorageConnectionFieldsContribution
  >();
  private readonly sourceIcons = new Map<
    string,
    StorageSourceIconContribution
  >();
  private readonly settingsSections: FeatureSettingsSectionContribution[] = [];
  private readonly commands: FeatureCommandContribution[] = [];
  private readonly overlays: FeatureOverlayContribution[] = [];
  private activityViews: ActivityViewContribution[] = [];
  private activityViewSnapshot: readonly ActivityViewContribution[] = [];
  private readonly activityViewListeners = new Set<() => void>();

  registerPreview(contribution: KindPreviewContribution): void {
    upsertById(this.previews, contribution);
  }

  registerThumbnail(contribution: KindThumbnailContribution): void {
    upsertById(this.thumbnails, contribution);
  }

  /** @deprecated 优先 registerKindAction({ panel: 'editor' }) */
  registerEditor(contribution: KindEditorContribution): void {
    this.registerKindAction({
      id: contribution.id,
      match: contribution.match,
      labelKey: contribution.labelKey ?? 'common.edit',
      titleKey: contribution.titleKey,
      icon: contribution.icon,
      order: contribution.priority,
      selection: 'single',
      panel: 'editor',
      component: contribution.component,
      placement: contribution.placement,
      savedMessageKey: contribution.savedMessageKey,
    });
  }

  /** @deprecated 优先 registerKindAction({ panel: 'process' }) */
  registerProcess(contribution: KindProcessContribution): void {
    this.registerKindAction({
      id: contribution.id,
      match: contribution.match,
      labelKey: contribution.labelKey ?? 'common.edit',
      titleKey: contribution.titleKey,
      icon: contribution.icon,
      order: contribution.priority,
      selection: 'both',
      panel: 'process',
      component: contribution.component,
      placement: contribution.placement,
      resultKeys: contribution.resultKeys,
    });
  }

  /**
   * 类型操作真源：壳层入口 + panel 接线。
   * 同步写入 editors/processes，便于旧 resolveEditor/Process 与 Host。
   */
  registerKindAction(contribution: KindActionContribution): void {
    const id = contribution.id.trim();
    if (!id || !contribution.labelKey.trim() || !contribution.component) {
      return;
    }
    const normalized: KindActionContribution = {
      ...contribution,
      id,
      selection:
        contribution.selection ??
        (contribution.panel === 'process' ? 'both' : 'single'),
    };
    upsertById(this.kindActions, normalized);

    if (normalized.panel === 'editor') {
      upsertById(this.editors, {
        id: normalized.id,
        match: normalized.match,
        component: normalized.component as ComponentType<KindEditorProps>,
        placement: normalized.placement,
        priority: normalized.order,
        labelKey: normalized.labelKey,
        titleKey: normalized.titleKey,
        icon: normalized.icon,
        savedMessageKey: normalized.savedMessageKey,
      });
      removeById(this.processes, normalized.id);
      return;
    }

    upsertById(this.processes, {
      id: normalized.id,
      match: normalized.match,
      component: normalized.component as ComponentType<KindProcessProps>,
      placement: normalized.placement,
      priority: normalized.order,
      labelKey: normalized.labelKey,
      titleKey: normalized.titleKey,
      icon: normalized.icon,
      resultKeys: normalized.resultKeys,
    });
    removeById(this.editors, normalized.id);
  }

  registerConnectionFields(
    contribution: StorageConnectionFieldsContribution,
  ): void {
    this.connectionFields.set(contribution.pluginId, contribution);
  }

  registerSourceIcon(contribution: StorageSourceIconContribution): void {
    this.sourceIcons.set(contribution.pluginId, contribution);
  }

  registerSettingsSection(
    contribution: FeatureSettingsSectionContribution,
  ): void {
    upsertById(this.settingsSections, contribution);
  }

  registerCommand(contribution: FeatureCommandContribution): void {
    upsertById(this.commands, contribution);
  }

  registerOverlay(contribution: FeatureOverlayContribution): void {
    upsertById(this.overlays, contribution);
  }

  registerActivityView(contribution: ActivityViewContribution): void {
    const id = contribution.id.trim();
    if (
      !id ||
      !contribution.pluginId.trim() ||
      !contribution.labelKey.trim() ||
      !contribution.component ||
      isBuiltinActivityBarId(id)
    ) {
      return;
    }
    upsertById(this.activityViews, { ...contribution, id });
    this.publishActivityViews();
  }

  unregisterPreview(id: string): boolean {
    return removeById(this.previews, id);
  }

  unregisterThumbnail(id: string): boolean {
    return removeById(this.thumbnails, id);
  }

  unregisterEditor(id: string): boolean {
    return this.unregisterKindAction(id);
  }

  unregisterProcess(id: string): boolean {
    return this.unregisterKindAction(id);
  }

  unregisterKindAction(id: string): boolean {
    const removed = removeById(this.kindActions, id);
    removeById(this.editors, id);
    removeById(this.processes, id);
    return removed;
  }

  unregisterConnectionFields(pluginId: string): boolean {
    return this.connectionFields.delete(pluginId);
  }

  unregisterSourceIcon(pluginId: string): boolean {
    return this.sourceIcons.delete(pluginId);
  }

  unregisterSettingsSection(id: string): boolean {
    return removeById(this.settingsSections, id);
  }

  unregisterCommand(id: string): boolean {
    return removeById(this.commands, id);
  }

  unregisterOverlay(id: string): boolean {
    return removeById(this.overlays, id);
  }

  unregisterActivityView(id: string): boolean {
    const removed = removeById(this.activityViews, id);
    if (removed) this.publishActivityViews();
    return removed;
  }

  resolvePreview(input: KindUiMatchInput): KindPreviewContribution | undefined {
    return pickBest(this.previews, c => c.match(input));
  }

  resolveThumbnail(
    input: KindUiMatchInput,
  ): KindThumbnailContribution | undefined {
    return pickBest(this.thumbnails, c => c.match(input));
  }

  resolveEditor(input: KindUiMatchInput): KindEditorContribution | undefined {
    return pickBest(this.editors, c => c.match(input));
  }

  resolveProcess(input: KindUiMatchInput): KindProcessContribution | undefined {
    return pickBest(this.processes, c => c.match(input));
  }

  getKindAction(id: string): KindActionContribution | undefined {
    return this.kindActions.find(action => action.id === id);
  }

  listKindActions(
    input: KindUiMatchInput,
    selection: 'single' | 'multiple',
  ): KindActionContribution[] {
    return this.kindActions
      .filter(action => {
        if (!action.match(input)) return false;
        const mode = action.selection ?? 'single';
        if (mode === 'both') return true;
        return mode === selection;
      })
      .sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id),
      );
  }

  resolveConnectionFields(
    pluginId: string,
  ): StorageConnectionFieldsContribution | undefined {
    return this.connectionFields.get(pluginId);
  }

  resolveSourceIcon(
    pluginId: string,
  ): StorageSourceIconContribution | undefined {
    return this.sourceIcons.get(pluginId);
  }

  resolveSettingsSection(
    id: string,
  ): FeatureSettingsSectionContribution | undefined {
    return this.settingsSections.find(section => section.id === id);
  }

  listConnectionPluginIds(): string[] {
    return [...this.connectionFields.keys()];
  }

  listSettingsSections(): FeatureSettingsSectionContribution[] {
    return [...this.settingsSections].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id),
    );
  }

  listCommands(): FeatureCommandContribution[] {
    return [...this.commands];
  }

  listOverlays(): FeatureOverlayContribution[] {
    return [...this.overlays];
  }

  listActivityViews(): readonly ActivityViewContribution[] {
    return this.activityViewSnapshot;
  }

  subscribeActivityViews(listener: () => void): () => void {
    this.activityViewListeners.add(listener);
    return () => {
      this.activityViewListeners.delete(listener);
    };
  }

  private publishActivityViews(): void {
    this.activityViewSnapshot = [...this.activityViews].sort(
      (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id),
    );
    for (const listener of this.activityViewListeners) listener();
  }
}

export const uiRegistry: UiContributionRegistry =
  new DefaultUiContributionRegistry();
