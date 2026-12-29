import type { PluginUiHost, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { graphLocaleResources } from './locales';
import { graphManifest } from './manifest';
import { bindGraphPluginApi, clearGraphPluginApi } from './pluginApp';
import { DEFAULT_GRAPH_ROOT, ROOT_SETTING_KEY } from './graphRoot';
import { graphLocale } from './locales/keys';
import { ensureStyle, removeStyle } from './styles';
import { contributeGraphUi, unregisterGraphUi } from './ui/contribute';
import { disposeGraphSettings } from './ui/GraphActivityView';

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
      contributes: {
        settings: [
          {
            key: ROOT_SETTING_KEY,
            type: 'string',
            default: DEFAULT_GRAPH_ROOT,
            scope: 'workspace',
            titleKey: graphLocale('root'),
            descriptionKey: graphLocale('rootHint'),
          },
        ],
      },
    },
    onload(api) {
      bindGraphPluginApi(api);
      ui = api.ui;
      ensureStyle();
      api.ui.registerLocales({
        pluginId: graphManifest.id,
        resources: graphLocaleResources,
      });
      contributeGraphUi(api.ui);
    },
    onunload() {
      disposeGraphSettings();
      if (ui) {
        unregisterGraphUi(ui);
        ui.unregisterLocales(graphManifest.id);
      }
      clearGraphPluginApi();
      removeStyle();
      ui = null;
    },
  };
}

export { createRuntimePlugin as createGraphRuntimePlugin };
export { GRAPH_ACTIVITY_VIEW_ID } from './manifest';
