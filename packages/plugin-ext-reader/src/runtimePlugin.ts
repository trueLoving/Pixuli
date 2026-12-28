import type { PluginUiHost, RuntimePlugin } from '@pixuli/core/plugin-runtime';
import { readerLocaleResources } from './locales';
import { readerManifest } from './manifest';
import { bindReaderPluginApp, clearReaderPluginApp } from './pluginApp';
import { ensureStyle, removeStyle } from './styles';
import { contributeReaderUi, unregisterReaderUi } from './ui/contribute';
import { disposeReaderSettings } from './ui/ReaderActivityView';

export function createRuntimePlugin(): RuntimePlugin {
  let ui: PluginUiHost | null = null;
  return {
    manifest: {
      id: readerManifest.id,
      name: readerManifest.name,
      version: readerManifest.version,
      origin: 'external',
      capabilities: ['feature'],
      platforms: ['desktop', 'mobile'],
    },
    onload(api) {
      bindReaderPluginApp(api.app);
      ui = api.ui;
      ensureStyle();
      api.ui.registerLocales({
        pluginId: readerManifest.id,
        resources: readerLocaleResources,
      });
      contributeReaderUi(api.ui);
    },
    onunload() {
      disposeReaderSettings();
      if (ui) {
        unregisterReaderUi(ui);
        ui.unregisterLocales(readerManifest.id);
      }
      clearReaderPluginApp();
      removeStyle();
      ui = null;
    },
  };
}

export { createRuntimePlugin as createReaderRuntimePlugin };
export { READER_ACTIVITY_VIEW_ID } from './manifest';
