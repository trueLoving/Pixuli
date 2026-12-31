import type { PluginUiHost, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { imageHostLocaleResources } from './locales';
import { imageHostManifest } from './manifest';
import { bindImageHostPluginApp, clearImageHostPluginApp } from './pluginApp';
import { contributeImageHostUi, unregisterImageHostUi } from './ui/contribute';

export function createImageHostRuntimePlugin(): RuntimePlugin {
  let ui: PluginUiHost | null = null;
  return {
    manifest: {
      id: imageHostManifest.id,
      name: imageHostManifest.name,
      version: imageHostManifest.version,
      origin: 'builtin',
      capabilities: ['feature'],
      // D2.14：官方可选，新装默认关
      tier: 'optional',
      defaultEnabled: false,
    },
    onload(api) {
      bindImageHostPluginApp(api.app);
      ui = api.ui;
      api.ui.registerLocales({
        pluginId: imageHostManifest.id,
        resources: imageHostLocaleResources,
      });
      contributeImageHostUi(api.ui);
    },
    async onunload() {
      if (ui) {
        unregisterImageHostUi(ui);
        ui.unregisterLocales(imageHostManifest.id);
      }
      clearImageHostPluginApp();
      ui = null;
    },
  };
}
