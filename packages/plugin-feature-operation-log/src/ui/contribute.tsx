import { ScrollText } from 'lucide-react';
import type { PluginUiHost } from '@pixuli/core/plugin-runtime';
import { opLogLocale } from '../locales/keys';
import {
  OPERATION_LOG_ACTIVITY_VIEW_ID,
  operationLogManifest,
} from '../manifest';
import { OperationLogActivityView } from './OperationLogActivityView';

export function contributeOperationLogUi(ui: PluginUiHost): void {
  ui.registerActivityView({
    id: OPERATION_LOG_ACTIVITY_VIEW_ID,
    pluginId: operationLogManifest.id,
    labelKey: opLogLocale('title'),
    order: 45,
    icon: <ScrollText size={22} aria-hidden />,
    component: OperationLogActivityView,
  });
}

export function unregisterOperationLogUi(ui: PluginUiHost): void {
  ui.unregisterActivityView(OPERATION_LOG_ACTIVITY_VIEW_ID);
}
