import {
  type PluginHostApi,
  type PluginUiHost,
  type RuntimePlugin,
} from '@pixuli/core/plugin-runtime';
import { lanShareManifest } from './manifest';
import { bindLanSharePluginApp, clearLanSharePluginApp } from './pluginApp';
import { migrateLegacyImportSettings } from './importSettingsMigration';
import {
  createLanShareController,
  getLanShareController,
  setLanShareController,
} from './lanShareServer';
import {
  bindTransferImportSettings,
  LAN_SHARE_SETTING_DEFINITIONS,
  LAN_SHARE_SETTINGS_NAMESPACE,
} from './transferImportStore';
import {
  contributeLanShareSettings,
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
  let unsubscribeWorkspace: (() => void) | null = null;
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
      contributes: {
        settingsNamespace: LAN_SHARE_SETTINGS_NAMESPACE,
        settings: LAN_SHARE_SETTING_DEFINITIONS,
      },
    },
    onload(api) {
      bindLanSharePluginApp(api.app);
      bindTransferImportSettings(api.settings);
      // 旧 data.json 的导入偏好迁入工作区 settings（每个工作区一次）
      void migrateLegacyImportSettings(api);
      unsubscribeWorkspace = api.app.subscribeWorkspace(() => {
        void migrateLegacyImportSettings(api);
      });
      ui = api.ui;
      api.ui.registerLocales({
        pluginId: lanShareManifest.id,
        resources: lanShareLocaleResources,
      });
      host = api.host;
      // 宿主不提供局域网服务时保持 null，界面按不支持降级
      const lanServer = api.host.capabilities.lanServer;
      setLanShareController(
        lanServer ? createLanShareController(api.app, lanServer) : null,
      );
      contributeLanShareUi(api.ui);
      contributeLanShareSettings(api.ui, api);
      registerLanShareHostService(api.host);
    },
    async onunload() {
      try {
        await getLanShareController()?.stop();
      } catch {
        // ignore
      }
      setLanShareController(null);
      if (host) unregisterLanShareHostService(host);
      if (ui) {
        unregisterLanShareUi(ui);
        ui.unregisterLocales(lanShareManifest.id);
      }
      unsubscribeWorkspace?.();
      unsubscribeWorkspace = null;
      bindTransferImportSettings(null);
      clearLanSharePluginApp();
      host = null;
      ui = null;
    },
  };
}
