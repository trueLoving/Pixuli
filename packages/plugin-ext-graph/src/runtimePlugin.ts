import type { PluginUiHost, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { graphLocaleResources } from './locales';
import { graphManifest } from './manifest';
import { bindGraphPluginApp, clearGraphPluginApp } from './pluginApp';
import { ensureStyle, removeStyle } from './styles';
import { contributeGraphUi, unregisterGraphUi } from './ui/contribute';

export function createRuntimePlugin(): RuntimePlugin {
  let ui: PluginUiHost | null = null;
  return {
    manifest: {
      id: graphManifest.id,
      name: graphManifest.name,
      version: graphManifest.version,
      origin: 'external',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
    },
    onload(api) {
      bindGraphPluginApp(api.app);
      ui = api.ui;
      ensureStyle();
      api.ui.registerLocales({
        pluginId: graphManifest.id,
        resources: graphLocaleResources,
      });
      contributeGraphUi(api.ui);
    },
    onunload() {
      if (ui) {
        unregisterGraphUi(ui);
        ui.unregisterLocales(graphManifest.id);
      }
      clearGraphPluginApp();
      removeStyle();
      ui = null;
    },
  };
}

export { createRuntimePlugin as createGraphRuntimePlugin };
export { GRAPH_ACTIVITY_VIEW_ID } from './manifest';
