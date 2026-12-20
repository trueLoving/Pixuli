import { afterEach, describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  createMemoryPluginSettingsHost,
  scopePluginSettingsApi,
  type PluginApi,
  type PluginAppApi,
} from '@pixuli/core/plugin-runtime';
import { migrateLegacyImportSettings } from '../importSettingsMigration';
import { lanShareManifest } from '../manifest';
import {
  bindTransferImportSettings,
  IMPORT_STRATEGY_KEY,
  IMPORT_TARGET_FOLDER_KEY,
  LAN_SHARE_SETTING_DEFINITIONS,
  LAN_SHARE_SETTINGS_NAMESPACE,
  readRememberedImportFolder,
  readRememberedImportStrategy,
  rememberImportFolder,
  rememberImportStrategy,
} from '../transferImportStore';

function setup(options: { root?: string | null; data?: unknown } = {}) {
  const host = createMemoryPluginSettingsHost();
  host.registerSchema(
    lanShareManifest.id,
    LAN_SHARE_SETTINGS_NAMESPACE,
    LAN_SHARE_SETTING_DEFINITIONS,
  );
  const settings = scopePluginSettingsApi(host, LAN_SHARE_SETTINGS_NAMESPACE);
  let data: unknown = options.data ?? null;
  const base = createEmptyPluginAppApi('desktop');
  const app: PluginAppApi = {
    ...base,
    getWorkspaceSnapshot: () => ({
      ...base.getWorkspaceSnapshot(),
      workspaceRootPath: options.root === undefined ? '/vault' : options.root,
    }),
    loadPluginData: async () => data,
    savePluginData: async (_id, next) => {
      data = next;
    },
  };
  const api = { app, settings } as Pick<PluginApi, 'app' | 'settings'>;
  return { api, settings, getData: () => data };
}

describe('lan-share import settings', () => {
  afterEach(() => bindTransferImportSettings(null));

  it('falls back to defaults when unbound', () => {
    bindTransferImportSettings(null);
    expect(readRememberedImportFolder()).toBeNull();
    expect(readRememberedImportStrategy()).toBe('skip');
  });

  it('declares workspace-scope keys under the lanShare namespace', () => {
    expect(LAN_SHARE_SETTING_DEFINITIONS.map(d => [d.key, d.scope])).toEqual([
      ['lanShare.import.targetFolder', 'workspace'],
      ['lanShare.import.strategy', 'workspace'],
    ]);
  });

  it('remembers folder and strategy through plugin settings', async () => {
    const { settings } = setup();
    bindTransferImportSettings(settings);
    rememberImportFolder('photos');
    rememberImportStrategy('replace');
    await settings.ready();
    expect(readRememberedImportFolder()).toBe('photos');
    expect(readRememberedImportStrategy()).toBe('replace');
    expect(settings.get(IMPORT_TARGET_FOLDER_KEY)).toBe('photos');
    expect(settings.get(IMPORT_STRATEGY_KEY)).toBe('replace');
  });

  it('treats an empty remembered folder as none', async () => {
    const { settings } = setup();
    bindTransferImportSettings(settings);
    rememberImportFolder('');
    expect(readRememberedImportFolder()).toBeNull();
  });

  it('migrates legacy data.json fields once and clears them', async () => {
    const { api, settings, getData } = setup({
      data: { targetFolder: 'inbox', strategy: 'overwrite', other: 1 },
    });
    await migrateLegacyImportSettings(api);
    expect(settings.get(IMPORT_TARGET_FOLDER_KEY)).toBe('inbox');
    expect(settings.get(IMPORT_STRATEGY_KEY)).toBe('overwrite');
    expect(getData()).toEqual({ other: 1 });

    // 用户恢复默认后不会再被旧值迁回
    await settings.set(IMPORT_TARGET_FOLDER_KEY, undefined);
    await migrateLegacyImportSettings(api);
    expect(settings.isSet(IMPORT_TARGET_FOLDER_KEY)).toBe(false);
  });

  it('keeps explicit settings over legacy values and ignores invalid ones', async () => {
    const { api, settings, getData } = setup({
      data: { targetFolder: 'old', strategy: 'nope' },
    });
    await settings.set(IMPORT_TARGET_FOLDER_KEY, 'new');
    await migrateLegacyImportSettings(api);
    expect(settings.get(IMPORT_TARGET_FOLDER_KEY)).toBe('new');
    expect(settings.isSet(IMPORT_STRATEGY_KEY)).toBe(false);
    expect(getData()).toEqual({});
  });

  it('does nothing without a workspace or legacy data', async () => {
    const noWorkspace = setup({ root: null, data: { targetFolder: 'x' } });
    await migrateLegacyImportSettings(noWorkspace.api);
    expect(noWorkspace.settings.isSet(IMPORT_TARGET_FOLDER_KEY)).toBe(false);
    expect(noWorkspace.getData()).toEqual({ targetFolder: 'x' });

    const noData = setup();
    await migrateLegacyImportSettings(noData.api);
    expect(noData.getData()).toBeNull();
  });
});
