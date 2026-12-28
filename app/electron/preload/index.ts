import { contextBridge, ipcRenderer } from 'electron';
import { loading } from '../../src/boot/loading';

contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args;
    return ipcRenderer.on(channel, (event, ...args) =>
      listener(event, ...args),
    );
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args;
    return ipcRenderer.off(channel, ...omit);
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args;
    return ipcRenderer.send(channel, ...omit);
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args;
    return ipcRenderer.invoke(channel, ...omit);
  },
});

contextBridge.exposeInMainWorld('workspaceAPI', {
  getRoot: () => ipcRenderer.invoke('workspace:getRoot'),
  pickRoot: () => ipcRenderer.invoke('workspace:pickRoot'),
  setRoot: (rootPath: string) =>
    ipcRenderer.invoke('workspace:setRoot', rootPath),
  readFile: (relativePath: string) =>
    ipcRenderer.invoke('workspace:readFile', relativePath),
  writeFile: (relativePath: string, data: Uint8Array) =>
    ipcRenderer.invoke('workspace:writeFile', relativePath, data),
  deleteFile: (relativePath: string) =>
    ipcRenderer.invoke('workspace:deleteFile', relativePath),
  copyFile: (fromRelativePath: string, toRelativePath: string) =>
    ipcRenderer.invoke('workspace:copyFile', fromRelativePath, toRelativePath),
  removeDir: (relativePath: string) =>
    ipcRenderer.invoke('workspace:removeDir', relativePath),
  listFiles: (relativeDir: string, recursive?: boolean) =>
    ipcRenderer.invoke('workspace:listFiles', relativeDir, recursive),
  exists: (relativePath: string) =>
    ipcRenderer.invoke('workspace:exists', relativePath),
});

/** 通用宿主能力通道：局域网 HTTP 服务。请求由主进程转给页面中的插件处理 */
contextBridge.exposeInMainWorld('pixuliHostAPI', {
  lanServer: {
    start: (options: { preferredPort?: number }) =>
      ipcRenderer.invoke('host:lanServer:start', options),
    stop: (id: string) => ipcRenderer.invoke('host:lanServer:stop', id),
    onRequest: (
      listener: (payload: {
        serverId: string;
        requestId: string;
        request: {
          method: string;
          url: string;
          headers: Record<string, string>;
          body?: Uint8Array;
        };
      }) => void,
    ) => {
      const handler = (
        _event: unknown,
        payload: Parameters<typeof listener>[0],
      ) => listener(payload);
      ipcRenderer.on('host:lanServer:request', handler);
      return () => {
        ipcRenderer.off('host:lanServer:request', handler);
      };
    },
    respond: (
      requestId: string,
      response: {
        status: number;
        headers?: Record<string, string>;
        body?: Uint8Array | string;
      },
    ) => ipcRenderer.send('host:lanServer:response', { requestId, response }),
  },
});

contextBridge.exposeInMainWorld('pixuliDeepLink', {
  onOpen: (callback: (url: string) => void) => {
    const listener = (_event: unknown, url: string) => {
      if (typeof url === 'string') callback(url);
    };
    ipcRenderer.on('pixuli:deep-link', listener);
    return () => {
      ipcRenderer.off('pixuli:deep-link', listener);
    };
  },
  getPending: () =>
    ipcRenderer.invoke('pixuli:getPendingDeepLink') as Promise<string | null>,
});

contextBridge.exposeInMainWorld('pluginsAPI', {
  getRoot: () => ipcRenderer.invoke('plugins:getRoot'),
  discover: () => ipcRenderer.invoke('plugins:discover'),
  readText: (relativePath: string) =>
    ipcRenderer.invoke('plugins:readText', relativePath),
  installFromDirectory: () =>
    ipcRenderer.invoke('plugins:installFromDirectory'),
  installFromPackage: () => ipcRenderer.invoke('plugins:installFromPackage'),
  uninstall: (pluginId: string) =>
    ipcRenderer.invoke('plugins:uninstall', pluginId),
});

contextBridge.exposeInMainWorld('settingsAPI', {
  read: () => ipcRenderer.invoke('settings:read'),
  write: (text: string) => ipcRenderer.invoke('settings:write', text),
});

contextBridge.exposeInMainWorld('sourcesAPI', {
  read: () => ipcRenderer.invoke('sources:read'),
  write: (text: string) => ipcRenderer.invoke('sources:write', text),
});

contextBridge.exposeInMainWorld('workspaceSessionsAPI', {
  read: () => ipcRenderer.invoke('workspaceSessions:read'),
  write: (text: string) => ipcRenderer.invoke('workspaceSessions:write', text),
});

contextBridge.exposeInMainWorld('workspaceViewsAPI', {
  read: () => ipcRenderer.invoke('workspaceViews:read'),
  write: (text: string) => ipcRenderer.invoke('workspaceViews:write', text),
});

contextBridge.exposeInMainWorld('workspaceModeAPI', {
  read: () => ipcRenderer.invoke('workspaceMode:read'),
  write: (text: string) => ipcRenderer.invoke('workspaceMode:write', text),
});

loading();
