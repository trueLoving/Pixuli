import { Wifi } from 'lucide-react';
import type { PluginHostApi, PluginUiHost } from '@pixuli/core/plugin-runtime';
import { lanLocale } from '../locales/keys';
import { lanShareManifest } from '../manifest';
import { useTransferImportStore } from '../transferImportStore';
import { SettingsLanSharePanel } from './SettingsLanSharePanel';
import { TransferImportHost } from './TransferImportHost';
import '../types';

const SETTINGS_SECTION_ID = 'feature.lan-share';
const HOST_SERVICE_ID = 'lan-share';
const IMPORT_COMMAND_ID = 'feature.lan-share.import';
const OVERLAY_ID = 'feature.lan-share.import-host';

export function contributeLanShareUi(ui: PluginUiHost): void {
  ui.registerSettingsSection({
    id: SETTINGS_SECTION_ID,
    pluginId: lanShareManifest.id,
    labelKey: lanLocale('menuLabel'),
    groupKey: 'settings.groupAccess',
    order: 10,
    // Host 控制台仅 Desktop；插件本体还可在 mobile 用导入/深链
    platforms: ['desktop'],
    icon: <Wifi size={18} />,
    component: SettingsLanSharePanel,
  });

  ui.registerCommand({
    id: IMPORT_COMMAND_ID,
    pluginId: lanShareManifest.id,
    labelKey: lanLocale('importPick'),
    placements: ['toolbar'],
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

export function unregisterLanShareUi(ui: PluginUiHost): void {
  ui.unregisterSettingsSection(SETTINGS_SECTION_ID);
  ui.unregisterCommand(IMPORT_COMMAND_ID);
  ui.unregisterOverlay(OVERLAY_ID);
}

/** Renderer 侧 Host 服务：转发到 Electron preload `lanShareAPI` */
export function registerLanShareHostService(host: PluginHostApi): void {
  host.registerService({
    id: HOST_SERVICE_ID,
    async start() {
      await window.lanShareAPI?.start();
    },
    async stop() {
      await window.lanShareAPI?.stop();
    },
    getStatus() {
      return window.lanShareAPI?.getStatus();
    },
  });
}

export function unregisterLanShareHostService(host: PluginHostApi): void {
  host.unregisterService(HOST_SERVICE_ID);
}

export { SETTINGS_SECTION_ID, HOST_SERVICE_ID, IMPORT_COMMAND_ID, OVERLAY_ID };
