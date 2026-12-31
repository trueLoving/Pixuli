import {
  createEmptyPluginAppApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';

/**
 * App 壳能力延迟注入，避免 runtime ↔ uiStore ↔ registry 循环依赖。
 * main / App 启动时 set；Runtime 持有转发代理。
 */
let impl: PluginAppApi = createEmptyPluginAppApi('web');

export function setPluginAppApi(next: PluginAppApi): void {
  impl = next;
}

export function getPluginAppApi(): PluginAppApi {
  return impl;
}

/** Runtime 注入用：方法转发到当前 impl */
export function createDeferredPluginAppApi(): PluginAppApi {
  return {
    getPlatform: () => getPluginAppApi().getPlatform(),
    showError: message => getPluginAppApi().showError(message),
    showSuccess: message => getPluginAppApi().showSuccess(message),
    closeSettingsModal: () => getPluginAppApi().closeSettingsModal(),
    getWorkspaceSnapshot: () => getPluginAppApi().getWorkspaceSnapshot(),
    subscribeWorkspace: listener =>
      getPluginAppApi().subscribeWorkspace(listener),
    loadAssets: () => getPluginAppApi().loadAssets(),
    importDirForSelectedFolder: folder =>
      getPluginAppApi().importDirForSelectedFolder(folder),
    getVault: () => getPluginAppApi().getVault(),
    getSyncEngine: () => getPluginAppApi().getSyncEngine(),
    loadPluginData: pluginId => getPluginAppApi().loadPluginData(pluginId),
    savePluginData: (pluginId, data) =>
      getPluginAppApi().savePluginData(pluginId, data),
    downloadTextFile: options => getPluginAppApi().downloadTextFile(options),
    getRemoteLinkSnapshot: () => getPluginAppApi().getRemoteLinkSnapshot(),
    resolvePublicUrl: relativePath =>
      getPluginAppApi().resolvePublicUrl(relativePath),
    copyText: text => getPluginAppApi().copyText(text),
  };
}
