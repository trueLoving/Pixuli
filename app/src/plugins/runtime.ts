import {
  composeRuntimePlugins,
  createPluginRuntime,
  isWorkspaceScopedPlugin,
  type PluginLoadResult,
  type PluginRuntime,
} from '@pixuli/core/plugin-runtime';
import { createImageHostRuntimePlugin } from '@pixuli/feature-image-host/runtime';
import { createLanShareRuntimePlugin } from '@pixuli/feature-lan-share/runtime';
import { createOperationLogRuntimePlugin } from '@pixuli/feature-operation-log/runtime';
import { createImageRuntimePlugin } from '@pixuli/kind-image/runtime';
import { createMarkdownRuntimePlugin } from '@pixuli/kind-markdown/runtime';
import { createPdfRuntimePlugin } from '@pixuli/kind-pdf/runtime';
import { createTextRuntimePlugin } from '@pixuli/kind-text/runtime';
import { createVideoRuntimePlugin } from '@pixuli/kind-video/runtime';
import { createGitHubRuntimePlugin } from '@pixuli/storage-github/runtime';
import { createGiteeRuntimePlugin } from '@pixuli/storage-gitee/runtime';
import { contributeAllPluginUi } from './contributeUi';
import {
  captureLegacyEnabledExternalPlugins,
  captureLegacyEnabledOptionalFeatures,
} from './legacyExternalPlugins';
import { loadExternalPlugins } from './loadExternalPlugins';
import { LocalStoragePluginStateStore } from './localStorageStateStore';
import { enablePersistedStoragePlugins } from './migratePersistedStoragePlugins';
import { createDeferredPluginAppApi } from './pluginAppApiHolder';
import { createAppPluginHostApi } from './hostCapabilities';
import { createAppPluginSettingsHost } from './pluginSettingsHost';
import { createAppPluginUiHost } from './pluginUiHost';
import { kindRegistry, storageRegistry } from './registries';
import { getPlatform } from '@/platforms/platform';

export { kindRegistry, storageRegistry };

const stateStore = new LocalStoragePluginStateStore();
captureLegacyEnabledExternalPlugins(stateStore.list());

export const pluginRuntime: PluginRuntime = createPluginRuntime(
  {
    storage: storageRegistry,
    kinds: kindRegistry,
    ui: createAppPluginUiHost(),
    host: createAppPluginHostApi(),
    app: createDeferredPluginAppApi(),
    settings: createAppPluginSettingsHost(),
    platform: getPlatform(),
  },
  stateStore,
);

/** Feature 插件与 App 共用的事件总线 */
export const pluginEvents = pluginRuntime.api.events;

/** D2.14：基础 Kind 对外合并为一个核心插件，代码仍按类型分包 */
export const FILES_PLUGIN_ID = 'core.files';

pluginRuntime.registerBuiltin(createGitHubRuntimePlugin);
pluginRuntime.registerBuiltin(createGiteeRuntimePlugin);
pluginRuntime.registerBuiltin(
  composeRuntimePlugins(
    {
      id: FILES_PLUGIN_ID,
      name: 'Files',
      version: '1.0.0',
      origin: 'builtin',
      tier: 'core',
    },
    [
      createImageRuntimePlugin,
      createPdfRuntimePlugin,
      createMarkdownRuntimePlugin,
      createTextRuntimePlugin,
      createVideoRuntimePlugin,
    ],
  ),
);
pluginRuntime.registerBuiltin(createLanShareRuntimePlugin);
pluginRuntime.registerBuiltin(createImageHostRuntimePlugin);
pluginRuntime.registerBuiltin(createOperationLogRuntimePlugin);

/**
 * 连接簿载入后，按其中的存储源启用对应插件，并记录升级前的可选插件启用快照。
 * 快照只写一次；须在无 plugins.json 的工作区读取快照之前完成。
 */
export function applyPersistedStoragePlugins(): void {
  enablePersistedStoragePlugins(pluginRuntime);
  captureLegacyEnabledOptionalFeatures(stateStore.list(), id => {
    const manifest = pluginRuntime.getManifest(id);
    return manifest != null && isWorkspaceScopedPlugin(manifest);
  });
}

let bootResults: PluginLoadResult[] | null = null;
let resolveExternalRegistered: () => void = () => {};

/**
 * 第三方插件扫描注册完成（不含加载）。
 * 第三方由工作区协调器按 `.pixuli/plugins.json` 加载（D2.14）。
 */
export const externalPluginsRegistered = new Promise<void>(resolve => {
  resolveExternalRegistered = resolve;
});
let externalLoadStarted = false;

/** 同步启动内置插件（模块导入侧与测试可用） */
export function startPluginRuntime(): PluginLoadResult[] {
  if (!bootResults) {
    bootResults = pluginRuntime.startSync();
    contributeAllPluginUi();
    if (!externalLoadStarted) {
      externalLoadStarted = true;
      void loadExternalPlugins(pluginRuntime)
        .catch(() => [])
        .finally(() => resolveExternalRegistered());
    }
  }
  return bootResults;
}

startPluginRuntime();
