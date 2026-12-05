import {
  PLUGIN_EVENT,
  type PluginUiHost,
  type RuntimePlugin,
} from '@pixuli/core/plugin-runtime';
import { operationLogLocaleResources } from './locales';
import { useLogStore } from './logStore';
import {
  OPERATION_LOG_SETTINGS_SECTION_ID,
  operationLogManifest,
} from './manifest';
import {
  bindOperationLogPluginApp,
  clearOperationLogPluginApp,
} from './pluginApp';
import type { OperationLogAddPayload } from './types';
import {
  contributeOperationLogUi,
  unregisterOperationLogUi,
} from './ui/contribute';

function isOperationLogAddPayload(
  payload: unknown,
): payload is OperationLogAddPayload {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return typeof p.action === 'string' && typeof p.status === 'string';
}

export function createOperationLogRuntimePlugin(): RuntimePlugin {
  let ui: PluginUiHost | null = null;
  let unsubscribe: (() => void) | null = null;

  return {
    manifest: {
      id: operationLogManifest.id,
      name: operationLogManifest.name,
      version: operationLogManifest.version,
      origin: 'builtin',
      capabilities: ['feature'],
      // 三端 localStorage；D2.10：旁路可观测，默认开、目标态可关
      defaultEnabled: true,
    },
    onload(api) {
      bindOperationLogPluginApp(api.app);
      ui = api.ui;
      api.ui.registerLocales({
        pluginId: operationLogManifest.id,
        resources: operationLogLocaleResources,
      });
      contributeOperationLogUi(api.ui);

      unsubscribe = api.events.on(PLUGIN_EVENT.operationLogAdd, payload => {
        if (!isOperationLogAddPayload(payload)) return;
        useLogStore
          .getState()
          .addLog(payload.action, payload.status, payload.options);
      });

      void useLogStore.getState().loadLogs();
    },
    async onunload() {
      unsubscribe?.();
      unsubscribe = null;
      if (ui) {
        unregisterOperationLogUi(ui);
        ui.unregisterLocales(operationLogManifest.id);
      }
      clearOperationLogPluginApp();
      ui = null;
    },
  };
}

export { OPERATION_LOG_SETTINGS_SECTION_ID };
