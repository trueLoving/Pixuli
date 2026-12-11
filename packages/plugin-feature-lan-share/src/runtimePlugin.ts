import {
  createWorkspacePluginSettings,
  type PluginHostApi,
  type PluginUiHost,
  type RuntimePlugin,
} from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from './manifest';
import { bindLanSharePluginApp, clearLanSharePluginApp } from './pluginApp';
import {
  bindTransferImportSettings,
  DEFAULT_TRANSFER_IMPORT_SETTINGS,
  parseTransferImportSettings,
} from './transferImportStore';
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
      // D2.14：官方可选，新装默认关；老用户已有持久化启用态则保持
      tier: 'optional',
      defaultEnabled: false,
    },
    onload(api) {
      bindLanSharePluginApp(api.app);
      bindTransferImportSettings(
        createWorkspacePluginSettings({
          app: api.app,
          pluginId: lanShareManifest.id,
          defaults: DEFAULT_TRANSFER_IMPORT_SETTINGS,
          parse: parseTransferImportSettings,
        }),
      );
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
      bindTransferImportSettings(null);
      clearLanSharePluginApp();
      host = null;
      ui = null;
    },
  };
}
