/**
 * 操作日志服务：@pixuli/core/operation-log + localStorage 适配器
 */

import {
  OperationLogService,
  type IOperationLogStorage,
} from '@pixuli/core/operation-log';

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

let instance: OperationLogService | null = null;

export function getLogService(): OperationLogService {
  if (!instance) {
    instance = new OperationLogService(webStorageAdapter, {
      storageKey: STORAGE_KEY,
      maxLogs: 10000,
    });
  }
  return instance;
}

/** 测试 / onunload 可重置单例 */
export function resetLogServiceForTests(): void {
  instance = null;
}
