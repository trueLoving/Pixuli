import {
  createPluginRuntime,
  type PluginLoadResult,
  type PluginRuntime,
} from '@pixuli/core/plugin-runtime';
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
import { loadExternalPlugins } from './loadExternalPlugins';
import { LocalStoragePluginStateStore } from './localStorageStateStore';
import { enablePersistedStoragePlugins } from './migratePersistedStoragePlugins';
import { createDeferredPluginAppApi } from './pluginAppApiHolder';
import { createAppPluginUiHost } from './pluginUiHost';
import { kindRegistry, storageRegistry } from './registries';
import { getPlatform } from '@/platforms/platform';

export { kindRegistry, storageRegistry };

const stateStore = new LocalStoragePluginStateStore();

export const pluginRuntime: PluginRuntime = createPluginRuntime(
  {
    storage: storageRegistry,
    kinds: kindRegistry,
    ui: createAppPluginUiHost(),
    app: createDeferredPluginAppApi(),
    platform: getPlatform(),
  },
  stateStore,
);

/** Feature 插件与 App 共用的事件总线 / host 注册表 */
export const pluginEvents = pluginRuntime.api.events;
export const pluginHost = pluginRuntime.api.host;

pluginRuntime.registerBuiltin(createGitHubRuntimePlugin);
pluginRuntime.registerBuiltin(createGiteeRuntimePlugin);
pluginRuntime.registerBuiltin(createImageRuntimePlugin);
pluginRuntime.registerBuiltin(createPdfRuntimePlugin);
pluginRuntime.registerBuiltin(createMarkdownRuntimePlugin);
pluginRuntime.registerBuiltin(createTextRuntimePlugin);
pluginRuntime.registerBuiltin(createVideoRuntimePlugin);
pluginRuntime.registerBuiltin(createLanShareRuntimePlugin);
pluginRuntime.registerBuiltin(createOperationLogRuntimePlugin);

enablePersistedStoragePlugins(pluginRuntime);

let bootResults: PluginLoadResult[] | null = null;
let externalLoadStarted = false;

/** 同步启动内置插件（模块导入侧与测试可用） */
export function startPluginRuntime(): PluginLoadResult[] {
  if (!bootResults) {
    bootResults = pluginRuntime.startSync();
    contributeAllPluginUi();
    if (!externalLoadStarted) {
      externalLoadStarted = true;
      void loadExternalPlugins(pluginRuntime);
    }
  }
  return bootResults;
}

startPluginRuntime();
