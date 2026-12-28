import { describe, expect, it } from 'vitest';
import { parseUserSettings } from '../../settings';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import { WORKSPACE_PATHS } from '../paths';
import {
  parseSyncPullModeDefault,
  readSyncPullModeDefault,
  writeSyncPullModeDefault,
} from '../syncPullMode';
import {
  readWorkspaceSettings,
  writeWorkspaceSettings,
} from '../workspaceSettings';

describe('syncPullModeDefault', () => {
  it('parses legal values and falls back to lazy', () => {
    expect(parseSyncPullModeDefault('all-dirty')).toBe('all-dirty');
    expect(parseSyncPullModeDefault('lazy')).toBe('lazy');
    expect(parseSyncPullModeDefault('nope')).toBe('lazy');
    expect(parseSyncPullModeDefault(undefined)).toBe('lazy');
  });

  it('reads and writes the workspace settings key', async () => {
    const adapter = new MemoryWorkspaceAdapter();
    await adapter.pickRoot();

    expect(await readSyncPullModeDefault(adapter)).toBe('lazy');
    expect(await adapter.exists(WORKSPACE_PATHS.settings)).toBe(false);

    await writeWorkspaceSettings(
      adapter,
      parseUserSettings({
        schemaVersion: 1,
        'sync.ignorePatterns': ['tmp/**'],
      }),
    );
    await writeSyncPullModeDefault(adapter, 'all-dirty');
    expect(await readSyncPullModeDefault(adapter)).toBe('all-dirty');
    const file = await readWorkspaceSettings(adapter);
    expect(file['sync.ignorePatterns']).toEqual(['tmp/**']);
    expect(file['sync.pullModeDefault']).toBe('all-dirty');
  });
});
