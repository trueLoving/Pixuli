import type { PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi.app；onunload 清空（非 App 侧专用 bridge） */
let appApi: PluginAppApi | null = null;

export function bindGraphPluginApp(api: PluginAppApi): void {
  appApi = api;
}

export function clearGraphPluginApp(): void {
  appApi = null;
}

export function getGraphPluginApp(): PluginAppApi | null {
  return appApi;
}

export function requireGraphPluginApp(): PluginAppApi {
  if (!appApi) {
    throw new Error('Graph plugin app API is not bound (plugin not loaded)');
  }
  return appApi;
}
