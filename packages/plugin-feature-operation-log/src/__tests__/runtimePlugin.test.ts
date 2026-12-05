import { describe, expect, it, vi } from 'vitest';
import {
  PLUGIN_EVENT,
  createEmptyPluginAppApi,
  createEmptyPluginUiHost,
  createPluginEventBus,
  createPluginHostApi,
} from '@pixuli/core/plugin-runtime';
import { createKindPluginRegistry } from '@pixuli/core/kinds';
import { createStoragePluginRegistry } from '@pixuli/core/plugins';
import { LogActionType, LogStatus } from '../types';
import { createOperationLogRuntimePlugin } from '../runtimePlugin';
import { useLogStore } from '../logStore';
import { resetLogServiceForTests } from '../logService';

describe('createOperationLogRuntimePlugin', () => {
  it('registers settings section and records via events', async () => {
    resetLogServiceForTests();
    useLogStore.setState({
      logs: [],
      statistics: null,
      loading: false,
      error: null,
      filter: null,
    });

    const ui = createEmptyPluginUiHost();
    const registerSettingsSection = vi.fn();
    const registerLocales = vi.fn();
    const unregisterSettingsSection = vi.fn(() => true);
    const unregisterLocales = vi.fn(() => false);
    Object.assign(ui, {
      registerSettingsSection,
      registerLocales,
      unregisterSettingsSection,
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

    expect(registerSettingsSection).toHaveBeenCalled();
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
    expect(unregisterSettingsSection).toHaveBeenCalled();
    expect(unregisterLocales).toHaveBeenCalled();

    const before = useLogStore.getState().logs.length;
    events.emit(PLUGIN_EVENT.operationLogAdd, {
      action: LogActionType.DELETE,
      status: LogStatus.SUCCESS,
    });
    expect(useLogStore.getState().logs.length).toBe(before);
  });
});
