import { Wifi } from 'lucide-react';
import type {
  PluginApi,
  PluginHostApi,
  PluginUiHost,
} from '@pixuli/core/plugin-runtime';
import { lanLocale } from '../locales/keys';
import { lanShareManifest } from '../manifest';
import { useTransferImportStore } from '../transferImportStore';
import { getLanShareController } from '../lanShareServer';
import { LanShareActivityView } from './LanShareActivityView';
import { createLanShareSettingsView } from './LanShareSettingsView';
import { TransferImportHost } from './TransferImportHost';
import '../types';

const ACTIVITY_VIEW_ID = 'feature.lan-share';
const HOST_SERVICE_ID = 'lan-share';
const IMPORT_COMMAND_ID = 'feature.lan-share.import';
const OVERLAY_ID = 'feature.lan-share.import-host';
const SETTINGS_SECTION_ID = 'feature.lan-share.settings';

export function contributeLanShareUi(ui: PluginUiHost): void {
  ui.registerActivityView({
    id: ACTIVITY_VIEW_ID,
    pluginId: lanShareManifest.id,
    labelKey: lanLocale('title'),
    order: 35,
    icon: <Wifi size={22} aria-hidden />,
    component: LanShareActivityView,
  });

  // 主入口仅 Activity Bar；导入也可经 commandPalette / 深链 / 拖放
  ui.registerCommand({
    id: IMPORT_COMMAND_ID,
    pluginId: lanShareManifest.id,
    labelKey: lanLocale('importPick'),
    placements: ['commandPalette'],
    platforms: ['desktop', 'mobile'],
    run: () => {
      useTransferImportStore.getState().openImport();
    },
  });

  ui.registerOverlay({
    id: OVERLAY_ID,
    pluginId: lanShareManifest.id,
    platforms: ['desktop', 'mobile'],
    component: TransferImportHost,
  });
}

/** 设置 → 局域网共享：插件自己渲染导入偏好；App 只提供分区注册 */
export function contributeLanShareSettings(
  ui: PluginUiHost,
  api: Pick<PluginApi, 'app' | 'settings'>,
): void {
  ui.registerSettingsSection({
    id: SETTINGS_SECTION_ID,
    pluginId: lanShareManifest.id,
    labelKey: lanLocale('title'),
    platforms: ['desktop', 'mobile'],
    icon: <Wifi size={18} aria-hidden />,
    component: createLanShareSettingsView(api),
  });
}

export function unregisterLanShareUi(ui: PluginUiHost): void {
  ui.unregisterSettingsSection(SETTINGS_SECTION_ID);
  ui.unregisterActivityView(ACTIVITY_VIEW_ID);
  ui.unregisterCommand(IMPORT_COMMAND_ID);
  ui.unregisterOverlay(OVERLAY_ID);
}

/** 插件侧 Host 服务：操作插件自己的局域网服务 */
export function registerLanShareHostService(host: PluginHostApi): void {
  host.registerService({
    id: HOST_SERVICE_ID,
    async start() {
      await getLanShareController()?.start();
    },
    async stop() {
      await getLanShareController()?.stop();
    },
    getStatus() {
      return getLanShareController()?.getStatus();
    },
  });
}

export function unregisterLanShareHostService(host: PluginHostApi): void {
  host.unregisterService(HOST_SERVICE_ID);
}

export {
  ACTIVITY_VIEW_ID,
  HOST_SERVICE_ID,
  IMPORT_COMMAND_ID,
  OVERLAY_ID,
  SETTINGS_SECTION_ID,
};
