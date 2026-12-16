import type {
  PluginKindCapabilities,
  PluginUiHost,
} from '@pixuli/core/plugin-runtime';
import {
  createKindUiHostCapabilities,
  type KindUiHostCapabilities,
} from './kindHost';
import {
  registerPluginLocales,
  unregisterPluginLocales,
} from './pluginLocales';
import {
  uiRegistry,
  type ActivityViewContribution,
  type FeatureCommandContribution,
  type FeatureOverlayContribution,
  type FeatureSettingsSectionContribution,
  type KindActionContribution,
  type KindEditorContribution,
  type KindPreviewContribution,
  type KindProcessContribution,
  type KindThumbnailContribution,
  type StorageConnectionFieldsContribution,
  type StorageSourceIconContribution,
} from './uiRegistry';

/** 将 app uiRegistry + kindHost 适配为 PluginApi.ui */
export function createAppPluginUiHost(
  getCaps: () => KindUiHostCapabilities = createKindUiHostCapabilities,
): PluginUiHost {
  return {
    registerPreview(contribution) {
      uiRegistry.registerPreview(contribution as KindPreviewContribution);
    },
    registerThumbnail(contribution) {
      uiRegistry.registerThumbnail(contribution as KindThumbnailContribution);
    },
    registerEditor(contribution) {
      uiRegistry.registerEditor(contribution as KindEditorContribution);
    },
    registerProcess(contribution) {
      uiRegistry.registerProcess(contribution as KindProcessContribution);
    },
    registerKindAction(contribution) {
      uiRegistry.registerKindAction(contribution as KindActionContribution);
    },
    registerConnectionFields(contribution) {
      uiRegistry.registerConnectionFields(
        contribution as StorageConnectionFieldsContribution,
      );
    },
    registerSourceIcon(contribution) {
      uiRegistry.registerSourceIcon(
        contribution as StorageSourceIconContribution,
      );
    },
    registerSettingsSection(contribution) {
      uiRegistry.registerSettingsSection(
        contribution as FeatureSettingsSectionContribution,
      );
    },
    registerCommand(contribution) {
      uiRegistry.registerCommand(contribution as FeatureCommandContribution);
    },
    registerOverlay(contribution) {
      uiRegistry.registerOverlay(contribution as FeatureOverlayContribution);
    },
    registerActivityView(contribution) {
      uiRegistry.registerActivityView(contribution as ActivityViewContribution);
    },
    registerLocales(contribution) {
      registerPluginLocales(contribution);
    },
    unregisterPreview(id) {
      return uiRegistry.unregisterPreview(id);
    },
    unregisterThumbnail(id) {
      return uiRegistry.unregisterThumbnail(id);
    },
    unregisterEditor(id) {
      return uiRegistry.unregisterEditor(id);
    },
    unregisterProcess(id) {
      return uiRegistry.unregisterProcess(id);
    },
    unregisterKindAction(id) {
      return uiRegistry.unregisterKindAction(id);
    },
    unregisterConnectionFields(pluginId) {
      return uiRegistry.unregisterConnectionFields(pluginId);
    },
    unregisterSourceIcon(pluginId) {
      return uiRegistry.unregisterSourceIcon(pluginId);
    },
    unregisterSettingsSection(id) {
      return uiRegistry.unregisterSettingsSection(id);
    },
    unregisterCommand(id) {
      return uiRegistry.unregisterCommand(id);
    },
    unregisterOverlay(id) {
      return uiRegistry.unregisterOverlay(id);
    },
    unregisterActivityView(id) {
      return uiRegistry.unregisterActivityView(id);
    },
    unregisterLocales(pluginId) {
      return unregisterPluginLocales(pluginId);
    },
    getKindCapabilities() {
      // 契约侧 asset 为 AssetItem 子集；插件传入的仍是宿主资源
      return getCaps() as unknown as PluginKindCapabilities;
    },
  };
}
