import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MemoryWorkspaceAdapter,
  writeWorkspaceSettings,
} from '@pixuli/core/vault';
import { parseUserSettings } from '@pixuli/core/settings';

const mocks = vi.hoisted(() => ({
  adapter: null as unknown as MemoryWorkspaceAdapter,
  user: {
    schemaVersion: 1,
    'app.theme': 'dark',
    'library.viewMode': 'list',
    'lanShare.deviceName': 'Mac',
  } as Record<string, unknown> & { schemaVersion: number },
}));

vi.mock('@/features/workspace/workspaceRuntime', () => ({
  getWorkspaceVault: () => ({ adapter: mocks.adapter }),
}));

vi.mock('../userShellSettings', () => ({
  getCachedUserSettingsFile: () => mocks.user,
}));

import {
  getSetting,
  pauseLayeredSettings,
  patchWorkspaceSettings,
  resetLayeredSettingsForTest,
  setActiveWorkspaceForLayeredSettings,
  whenLayeredSettingsIdle,
} from '../layeredSettings';

async function readyAdapter(): Promise<MemoryWorkspaceAdapter> {
  const adapter = new MemoryWorkspaceAdapter();
  await adapter.pickRoot();
  return adapter;
}

describe('layeredSettings', () => {
  beforeEach(async () => {
    mocks.adapter = await readyAdapter();
    resetLayeredSettingsForTest();
  });

  it('merges user layer when no workspace is active', () => {
    expect(getSetting('app.theme')).toBe('dark');
    expect(getSetting('library.viewMode')).toBe('list');
  });

  it('loads workspace settings and lets workspace keys override', async () => {
    await mocks.adapter.writeFile(
      '.pixuli/settings.json',
      new TextEncoder().encode(
        JSON.stringify({
          schemaVersion: 1,
          'library.viewMode': 'grid',
          'sync.ignorePatterns': ['tmp/**'],
          'app.theme': 'light',
          'lanShare.deviceName': 'Hijack',
        }),
      ),
    );
    setActiveWorkspaceForLayeredSettings('/ws1');
    await whenLayeredSettingsIdle();
    expect(getSetting('library.viewMode')).toBe('grid');
    expect(getSetting('sync.ignorePatterns')).toEqual(['tmp/**']);
    expect(getSetting('app.theme')).toBe('dark');
    // 未声明 scope 的插件键默认按 workspace 合并
    expect(getSetting('lanShare.deviceName')).toBe('Hijack');
  });

  it('does not create settings.json when the workspace file is missing', async () => {
    setActiveWorkspaceForLayeredSettings('/ws1');
    await whenLayeredSettingsIdle();
    expect(await mocks.adapter.exists('.pixuli/settings.json')).toBe(false);
    expect(getSetting('library.viewMode')).toBe('list');
  });

  it('clears the workspace layer on pause and keeps user values', async () => {
    await writeWorkspaceSettings(
      mocks.adapter,
      parseUserSettings({ 'library.viewMode': 'grid' }),
    );
    setActiveWorkspaceForLayeredSettings('/ws1');
    await whenLayeredSettingsIdle();
    expect(getSetting('library.viewMode')).toBe('grid');

    await pauseLayeredSettings();
    expect(getSetting('library.viewMode')).toBe('list');
    expect(getSetting('app.theme')).toBe('dark');
  });

  it('writes only workspace-scope keys', async () => {
    setActiveWorkspaceForLayeredSettings('/ws1');
    await whenLayeredSettingsIdle();
    await patchWorkspaceSettings({
      'library.viewMode': 'grid',
      'app.theme': 'light',
    });
    expect(getSetting('library.viewMode')).toBe('grid');
    expect(getSetting('app.theme')).toBe('dark');
    const raw = new TextDecoder().decode(
      await mocks.adapter.readFile('.pixuli/settings.json'),
    );
    expect(raw).toContain('library.viewMode');
    expect(raw).not.toContain('app.theme');
  });

  it('does not wipe existing keys when patching before the first load finishes', async () => {
    await mocks.adapter.writeFile(
      '.pixuli/settings.json',
      new TextEncoder().encode(
        JSON.stringify({
          schemaVersion: 1,
          'sync.ignorePatterns': ['tmp/**'],
        }),
      ),
    );
    setActiveWorkspaceForLayeredSettings('/ws1');
    await patchWorkspaceSettings({ 'sync.pullModeDefault': 'all-dirty' });
    expect(getSetting('sync.ignorePatterns')).toEqual(['tmp/**']);
    expect(getSetting('sync.pullModeDefault')).toBe('all-dirty');
    const file = parseUserSettings(
      JSON.parse(
        new TextDecoder().decode(
          await mocks.adapter.readFile('.pixuli/settings.json'),
        ),
      ),
    );
    expect(file['sync.ignorePatterns']).toEqual(['tmp/**']);
    expect(file['sync.pullModeDefault']).toBe('all-dirty');
  });
});
