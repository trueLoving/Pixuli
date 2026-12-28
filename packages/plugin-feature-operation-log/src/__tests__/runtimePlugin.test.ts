import { describe, expect, it, vi } from 'vitest';
import {
  PLUGIN_EVENT,
  createEmptyPluginAppApi,
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { LogActionType, LogStatus } from '../types';
import { createOperationLogRuntimePlugin } from '../runtimePlugin';
import { useLogStore } from '../logStore';
import { resetLogServiceForTests } from '../logService';

describe('createOperationLogRuntimePlugin', () => {
  it('registers activity view and records via events', async () => {
    resetLogServiceForTests();
    useLogStore.setState({
      logs: [],
      statistics: null,
      loading: false,
      error: null,
      filter: null,
    });

    const ui = createEmptyPluginUiHost();
    const registerActivityView = vi.fn();
    const registerSettingsSection = vi.fn();
    const registerLocales = vi.fn();
    const unregisterActivityView = vi.fn(() => true);
    const unregisterLocales = vi.fn(() => false);
    Object.assign(ui, {
      registerActivityView,
      registerSettingsSection,
      registerLocales,
      unregisterActivityView,
      unregisterLocales,
    });

    const events = createPluginEventBus();
    const plugin = createOperationLogRuntimePlugin();
    expect(plugin.manifest.id).toBe('feature.operation-log');
    expect(plugin.manifest.capabilities).toContain('feature');
    expect(plugin.manifest.defaultEnabled).toBe(true);

    await plugin.onload({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui,
      events,
      host: createPluginHostApi(),
      app: createEmptyPluginAppApi('web'),
    });

    expect(registerActivityView).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'feature.operation-log',
        pluginId: 'feature.operation-log',
      }),
    );
    expect(registerSettingsSection).not.toHaveBeenCalled();
    expect(registerLocales).toHaveBeenCalled();

    events.emit(PLUGIN_EVENT.operationLogAdd, {
      action: LogActionType.UPLOAD,
      status: LogStatus.SUCCESS,
      options: { assetName: 'a.png' },
    });

    expect(
      useLogStore
        .getState()
        .logs.some(
          log =>
            log.action === LogActionType.UPLOAD && log.assetName === 'a.png',
        ),
    ).toBe(true);

    await plugin.onunload?.();
    expect(unregisterActivityView).toHaveBeenCalledWith(
      'feature.operation-log',
    );
    expect(unregisterLocales).toHaveBeenCalled();

    const before = useLogStore.getState().logs.length;
    events.emit(PLUGIN_EVENT.operationLogAdd, {
      action: LogActionType.DELETE,
      status: LogStatus.SUCCESS,
    });
    expect(useLogStore.getState().logs.length).toBe(before);
  });

  it('keeps logs per workspace', async () => {
    resetLogServiceForTests();
    useLogStore.setState({ logs: [], filter: null });

    const files = new Map<string, unknown>();
    const listeners = new Set<() => void>();
    let root: string | null = '/ws1';
    const app: PluginAppApi = {
      ...createEmptyPluginAppApi('desktop'),
      getWorkspaceSnapshot: () => ({
        localFolders: [],
        selectedFolderPath: null,
        workspaceLocalActive: root != null,
        workspaceRootPath: root,
      }),
      subscribeWorkspace: listener => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      loadPluginData: async () => (root ? (files.get(root) ?? null) : null),
      savePluginData: async (_id, data) => {
        if (root) files.set(root, data);
      },
    };
    const switchTo = async (next: string | null) => {
      root = next;
      for (const listener of listeners) listener();
      await new Promise(resolve => setTimeout(resolve, 0));
    };

    const events = createPluginEventBus();
    const plugin = createOperationLogRuntimePlugin();
    await plugin.onload({
      storage: createStoragePluginRegistry(),
      kinds: createKindPluginRegistry(),
      ui: createEmptyPluginUiHost(),
      events,
      host: createPluginHostApi(),
      app,
    });
    await new Promise(resolve => setTimeout(resolve, 0));

    events.emit(PLUGIN_EVENT.operationLogAdd, {
      action: LogActionType.UPLOAD,
      status: LogStatus.SUCCESS,
      options: { assetName: 'ws1.png' },
    });
    await new Promise(resolve => setTimeout(resolve, 600));
    expect(
      (files.get('/ws1') as { logs: { assetName?: string }[] }).logs[0]
        .assetName,
    ).toBe('ws1.png');

    await switchTo('/ws2');
    expect(useLogStore.getState().logs).toEqual([]);

    await switchTo('/ws1');
    expect(useLogStore.getState().logs.map(log => log.assetName)).toEqual([
      'ws1.png',
    ]);

    await plugin.onunload?.();
  });
});
