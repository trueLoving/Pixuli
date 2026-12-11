/**
 * 操作日志服务：@pixuli/core/operation-log + 存储适配器。
 * 有工作区时按工作区记录（`.pixuli/plugins/<id>/data.json`），新工作区从空开始；
 * 无工作区时落 localStorage。
 */

import {
  OperationLogService,
  type IOperationLogStorage,
} from '@pixuli/core/operation-log';
import type { PluginAppApi } from '@pixuli/core/plugin-runtime';
import { operationLogManifest } from './manifest';
import { getOperationLogPluginApp } from './pluginApp';

const STORAGE_KEY = 'pixuli-operation-logs';

const webStorageAdapter: IOperationLogStorage = {
  getItem: (key: string) =>
    Promise.resolve(
      typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null,
    ),
  setItem: (key: string, value: string) => {
    if (typeof localStorage === 'undefined') return Promise.resolve();
    try {
      localStorage.setItem(key, value);
      return Promise.resolve();
    } catch (e) {
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        console.error('LocalStorage quota exceeded');
      }
      return Promise.reject(e);
    }
  },
};

function currentWorkspaceRoot(app: PluginAppApi | null): string | null {
  return app?.getWorkspaceSnapshot().workspaceRootPath ?? null;
}

/** 绑定创建时的工作区；切换后旧实例的延迟写入直接丢弃，避免串到新工作区 */
function createWorkspaceStorageAdapter(
  app: PluginAppApi,
  root: string,
): IOperationLogStorage {
  const pluginId = operationLogManifest.id;
  return {
    getItem: async () => {
      const data = await app.loadPluginData(pluginId);
      const logs = (data as { logs?: unknown } | null)?.logs;
      return Array.isArray(logs) ? JSON.stringify(logs) : null;
    },
    setItem: async (_key, value) => {
      if (currentWorkspaceRoot(app) !== root) return;
      await app.savePluginData(pluginId, {
        version: 1,
        logs: JSON.parse(value) as unknown,
      });
    },
  };
}

let instance: OperationLogService | null = null;
let instanceRoot: string | null = null;

export function getLogService(): OperationLogService {
  const app = getOperationLogPluginApp();
  const root = currentWorkspaceRoot(app);
  if (!instance || instanceRoot !== root) {
    instanceRoot = root;
    instance = new OperationLogService(
      app && root
        ? createWorkspaceStorageAdapter(app, root)
        : webStorageAdapter,
      {
        storageKey: STORAGE_KEY,
        maxLogs: 10000,
      },
    );
  }
  return instance;
}

/** 测试 / onunload 可重置单例 */
export function resetLogServiceForTests(): void {
  instance = null;
  instanceRoot = null;
}
