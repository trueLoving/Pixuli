import { ScrollText } from 'lucide-react';
import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { opLogLocale } from '../locales/keys';
import {
  OPERATION_LOG_SETTINGS_SECTION_ID,
  operationLogManifest,
} from '../manifest';
import { SettingsOperationLogPanel } from './SettingsOperationLogPanel';

export function contributeOperationLogUi(ui: PluginUiHost): void {
  ui.registerSettingsSection({
    id: OPERATION_LOG_SETTINGS_SECTION_ID,
    pluginId: operationLogManifest.id,
    labelKey: opLogLocale('menuLabel'),
    groupKey: 'settings.groupExtensions',
    order: 20,
    icon: <ScrollText size={18} />,
    component: SettingsOperationLogPanel,
  });
}

export function unregisterOperationLogUi(ui: PluginUiHost): void {
  ui.unregisterSettingsSection(OPERATION_LOG_SETTINGS_SECTION_ID);
}
