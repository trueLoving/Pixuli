import type { PluginApi, PluginAppApi } from '@pixuli/core/plugin-runtime';

/** onload 时绑定 PluginApi；onunload 清空（非 App 侧专用 bridge） */
let pluginApi: PluginApi | null = null;

export function bindGraphPluginApi(api: PluginApi): void {
  pluginApi = api;
}

export function clearGraphPluginApi(): void {
  pluginApi = null;
}

export function getGraphPluginApi(): PluginApi | null {
  return pluginApi;
}

export function requireGraphPluginApi(): PluginApi {
  if (!pluginApi) {
    throw new Error('Graph plugin API is not bound (plugin not loaded)');
  }
  return pluginApi;
}

export function requireGraphPluginApp(): PluginAppApi {
  return requireGraphPluginApi().app;
}
