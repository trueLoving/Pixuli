import { describe, expect, it } from 'vitest';
import {
  createEmptyPluginAppApi,
  createWorkspacePluginSettings,
} from '@pixuli/core/plugin-runtime';
import {
  bindTransferImportSettings,
  DEFAULT_TRANSFER_IMPORT_SETTINGS,
  parseTransferImportSettings,
  readRememberedImportFolder,
  readRememberedImportStrategy,
  rememberImportFolder,
  rememberImportStrategy,
} from '../transferImportStore';

describe('transfer import settings', () => {
  it('parses valid fields only', () => {
    expect(
      parseTransferImportSettings({ targetFolder: 'a', strategy: 'replace' }),
    ).toEqual({ targetFolder: 'a', strategy: 'replace' });
    expect(
      parseTransferImportSettings({ targetFolder: 1, strategy: 'nope' }),
    ).toEqual({});
    expect(parseTransferImportSettings(null)).toEqual({});
  });

  it('falls back to defaults when unbound and remembers when bound', () => {
    bindTransferImportSettings(null);
    expect(readRememberedImportFolder()).toBeNull();
    expect(readRememberedImportStrategy()).toBe('skip');

    bindTransferImportSettings(
      createWorkspacePluginSettings({
        app: createEmptyPluginAppApi('desktop'),
        pluginId: 'feature.lan-share',
        defaults: DEFAULT_TRANSFER_IMPORT_SETTINGS,
        parse: parseTransferImportSettings,
      }),
    );
    rememberImportFolder('photos');
    rememberImportStrategy('replace');
    expect(readRememberedImportFolder()).toBe('photos');
    expect(readRememberedImportStrategy()).toBe('replace');
    bindTransferImportSettings(null);
  });
});
