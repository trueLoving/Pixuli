import type { PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi.app；onunload 清空 */
let appApi: PluginAppApi | null = null;

export function bindImageHostPluginApp(api: PluginAppApi): void {
  appApi = api;
}

export function clearImageHostPluginApp(): void {
  appApi = null;
}

export function getImageHostPluginApp(): PluginAppApi | null {
  return appApi;
}

export function requireImageHostPluginApp(): PluginAppApi {
  if (!appApi) {
    throw new Error(
      'Image Host plugin app API is not bound (plugin not loaded)',
    );
  }
  return appApi;
}
