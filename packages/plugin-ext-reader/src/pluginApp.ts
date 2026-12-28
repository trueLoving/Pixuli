import type { PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi.app；onunload 清空（非 App 侧专用 bridge） */
let appApi: PluginAppApi | null = null;

export function bindReaderPluginApp(api: PluginAppApi): void {
  appApi = api;
}

export function clearReaderPluginApp(): void {
  appApi = null;
}

export function getReaderPluginApp(): PluginAppApi | null {
  return appApi;
}

export function requireReaderPluginApp(): PluginAppApi {
  if (!appApi) {
    throw new Error('Reader plugin app API is not bound (plugin not loaded)');
  }
  return appApi;
}
