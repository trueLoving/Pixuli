import type { PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi.app；onunload 清空 */
let appApi: PluginAppApi | null = null;

export function bindOperationLogPluginApp(api: PluginAppApi): void {
  appApi = api;
}

export function clearOperationLogPluginApp(): void {
  appApi = null;
}

export function getOperationLogPluginApp(): PluginAppApi | null {
  return appApi;
}

export function requireOperationLogPluginApp(): PluginAppApi {
  if (!appApi) {
    throw new Error(
      'Operation Log plugin app API is not bound (plugin not loaded)',
    );
  }
  return appApi;
}
