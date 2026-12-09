import type {
  PluginHostApi,
  PluginUiHost,
  RuntimePlugin,
} from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from './manifest';
import { bindLanSharePluginApp, clearLanSharePluginApp } from './pluginApp';
import {
  contributeLanShareUi,
  registerLanShareHostService,
  unregisterLanShareHostService,
  unregisterLanShareUi,
} from './ui/contribute';
import './types';
import { lanShareLocaleResources } from './locales';

export function createLanShareRuntimePlugin(): RuntimePlugin {
  let ui: PluginUiHost | null = null;
  let host: PluginHostApi | null = null;
  return {
    manifest: {
      id: lanShareManifest.id,
      name: lanShareManifest.name,
      version: lanShareManifest.version,
      origin: 'builtin',
      capabilities: ['feature'],
      // D2.10：Desk/Mobile 深度能力；Web 不加载
      platforms: ['desktop', 'mobile'],
      // 已上线能力：默认开；产品目标态可再改为 false
      defaultEnabled: true,
    },
    onload(api) {
      bindLanSharePluginApp(api.app);
      ui = api.ui;
      api.ui.registerLocales({
        pluginId: lanShareManifest.id,
        resources: lanShareLocaleResources,
      });
      host = api.host;
      contributeLanShareUi(api.ui);
      registerLanShareHostService(api.host);
    },
    async onunload() {
      try {
        await window.lanShareAPI?.stop();
      } catch {
        // ignore
      }
      if (host) unregisterLanShareHostService(host);
      if (ui) {
        unregisterLanShareUi(ui);
        ui.unregisterLocales(lanShareManifest.id);
      }
      clearLanSharePluginApp();
      host = null;
      ui = null;
    },
  };
}
