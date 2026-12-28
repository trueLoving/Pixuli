import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App';
import { bootstrapCapacitorNative } from './capacitor-bootstrap';

import './i18n';
import './index.css';
import { loading } from './boot/loading';
import { loadAndApplyUserShellSettings } from '@/features/settings/applyUserShellSettings';
import { hydrateSourceStore } from '@/features/settings/sourceStore';
import {
  hydrateWorkspaceMode,
  hydrateWorkspaceSessions,
} from '@/features/workspace/workspacePersist';
import { hydrateWorkspaceViews } from '@/features/workspace/workspaceViewPersist';
import { bindLayeredSettingsLifecycle } from '@/features/settings/bindLayeredSettings';
import { bindWorkspacePluginLifecycle } from '@/plugins/bindWorkspacePlugins';
import { createAppPluginAppApi } from '@/plugins/createAppPluginAppApi';
import { installHostReact } from '@/plugins/installHostReact';
import { setPluginAppApi } from '@/plugins/pluginAppApiHolder';
import {
  applyPersistedStoragePlugins,
  startPluginRuntime,
} from '@/plugins/runtime';

// Desktop 生产包经 file:// 加载，pathname 是磁盘路径，只能用 hash 路由
const Router =
  window.location.protocol === 'file:' ? HashRouter : BrowserRouter;

function mountApp() {
  loading();
  installHostReact();
  setPluginAppApi(createAppPluginAppApi());
  startPluginRuntime();
  bindWorkspacePluginLifecycle();
  bindLayeredSettingsLifecycle();

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <Router>
        <App />
      </Router>
    </React.StrictMode>,
  );

  // 首帧后尽快收起 boot 遮罩，避免工作区恢复较慢时误以为一直卡在启动页
  requestAnimationFrame(() => {
    window.postMessage({ payload: 'removeLoading' }, window.location.origin);
  });
}

bootstrapCapacitorNative()
  .then(() => loadAndApplyUserShellSettings())
  .catch(error => {
    console.warn('[settings] load user shell failed:', error);
  })
  .then(() => hydrateSourceStore())
  .catch(error => {
    console.warn('[sources] load sources failed:', error);
  })
  .then(() => applyPersistedStoragePlugins())
  .catch(error => {
    console.warn('[plugins] enable persisted storage plugins failed:', error);
  })
  .then(() => hydrateWorkspaceSessions())
  .catch(error => {
    console.warn('[workspace-sessions] load sessions failed:', error);
  })
  .then(() => hydrateWorkspaceViews())
  .catch(error => {
    console.warn('[workspace-views] load views failed:', error);
  })
  .then(() => hydrateWorkspaceMode())
  .catch(error => {
    console.warn('[workspace-mode] load mode failed:', error);
  })
  .finally(mountApp);
