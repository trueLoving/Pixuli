import type { StoragePluginRegistry } from '@pixuli/core/plugins';
import type { PluginUiHost, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { giteeLocaleResources } from './locales';
import { giteeManifest } from './manifest';
import { registerGiteeProvider } from './register';
import { contributeGiteeUi, unregisterGiteeUi } from './ui/contribute';

export function createGiteeRuntimePlugin(): RuntimePlugin {
  let storage: StoragePluginRegistry | null = null;
  let ui: PluginUiHost | null = null;
  return {
    manifest: {
      id: giteeManifest.id,
      name: giteeManifest.name,
      version: giteeManifest.version,
      origin: 'builtin',
      capabilities: ['storage'],
      // D2.14：官方可选；已有 Gitee 源/会话的用户由 App 迁移强制启用
      tier: 'optional',
      defaultEnabled: false,
    },
    onload(api) {
      storage = api.storage;
      ui = api.ui;
      api.ui.registerLocales({
        pluginId: giteeManifest.id,
        resources: giteeLocaleResources,
      });
      registerGiteeProvider(api.storage);
      contributeGiteeUi(api.ui);
    },
    onunload() {
      if (ui) {
        unregisterGiteeUi(ui);
        ui.unregisterLocales(giteeManifest.id);
      }
      storage?.unregister(giteeManifest.id);
      storage = null;
      ui = null;
    },
  };
}
