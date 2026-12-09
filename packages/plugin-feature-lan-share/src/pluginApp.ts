import type { PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi.app；onunload 清空（非 App 侧专用 bridge） */
let appApi: PluginAppApi | null = null;

export function bindLanSharePluginApp(api: PluginAppApi): void {
  appApi = api;
}

export function clearLanSharePluginApp(): void {
  appApi = null;
}

export function getLanSharePluginApp(): PluginAppApi | null {
  return appApi;
}

export function requireLanSharePluginApp(): PluginAppApi {
  if (!appApi) {
    throw new Error(
      'LAN Share plugin app API is not bound (plugin not loaded)',
    );
  }
  return appApi;
}
