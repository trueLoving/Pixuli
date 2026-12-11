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
  let unsubscribeWorkspace: (() => void) | null = null;

  return {
    manifest: {
      id: operationLogManifest.id,
      name: operationLogManifest.name,
      version: operationLogManifest.version,
      origin: 'builtin',
      capabilities: ['feature'],
      // 按工作区记录（无工作区落 localStorage）；D2.10：旁路可观测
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

      // 日志按工作区记录：切换工作区后重载对应日志
      let root = api.app.getWorkspaceSnapshot().workspaceRootPath;
      unsubscribeWorkspace = api.app.subscribeWorkspace(() => {
        const next = api.app.getWorkspaceSnapshot().workspaceRootPath;
        if (next === root) return;
        root = next;
        const { filter, loadLogs } = useLogStore.getState();
        void loadLogs(filter ? { filter } : undefined);
      });
    },
    async onunload() {
      unsubscribe?.();
      unsubscribe = null;
      unsubscribeWorkspace?.();
      unsubscribeWorkspace = null;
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
