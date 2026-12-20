import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryWorkspaceAdapter } from '@pixuli/core/vault';
import { parseUserSettings } from '@pixuli/core/settings';

const mocks = vi.hoisted(() => ({
  adapter: null as unknown as MemoryWorkspaceAdapter,
  user: { schemaVersion: 1 } as Record<string, unknown> & {
    schemaVersion: number;
  },
  patchUser: vi.fn(),
}));

vi.mock('@/features/workspace/workspaceRuntime', () => ({
  getWorkspaceVault: () => ({ adapter: mocks.adapter }),
}));

vi.mock('@/features/settings/userShellSettings', () => ({
  getCachedUserSettingsFile: () => mocks.user,
  patchUserSettings: (...args: unknown[]) => {
    mocks.patchUser(...args);
    const patch = args[0] as Record<string, unknown>;
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) delete mocks.user[key];
      else mocks.user[key] = value;
    }
  },
}));

import {
  resetLayeredSettingsForTest,
  setActiveWorkspaceForLayeredSettings,
  whenLayeredSettingsIdle,
} from '@/features/settings/layeredSettings';
import {
  createAppPluginSettingsHost,
  pluginSettingsSchema,
} from '../pluginSettingsHost';

const ROOT = {
  key: 'ext.notes.root',
  type: 'string' as const,
  default: '',
  scope: 'workspace' as const,
};
const DEVICE = {
  key: 'ext.notes.device',
  type: 'string' as const,
  default: 'unknown',
  scope: 'machine' as const,
};

describe('createAppPluginSettingsHost', () => {
  beforeEach(async () => {
    const adapter = new MemoryWorkspaceAdapter();
    await adapter.pickRoot();
    mocks.adapter = adapter;
    mocks.user = { schemaVersion: 1 };
    mocks.patchUser.mockClear();
    resetLayeredSettingsForTest();
    pluginSettingsSchema.unregister('ext.notes');
  });

  it('reads defaults and workspace values after the workspace layer loads', async () => {
    await mocks.adapter.writeFile(
      '.pixuli/settings.json',
      new TextEncoder().encode(
        JSON.stringify({ schemaVersion: 1, 'ext.notes.root': 'diary' }),
      ),
    );
    const host = createAppPluginSettingsHost();
    host.registerSchema('ext.notes', 'ext.notes', [ROOT]);
    expect(host.get('ext.notes.root')).toBe('');
    expect(host.isSet('ext.notes.root')).toBe(false);

    setActiveWorkspaceForLayeredSettings('/ws1');
    await host.ready();
    expect(host.get('ext.notes.root')).toBe('diary');
    expect(host.isSet('ext.notes.root')).toBe(true);
  });

  it('writes workspace-scope keys to .pixuli/settings.json', async () => {
    const host = createAppPluginSettingsHost();
    host.registerSchema('ext.notes', 'ext.notes', [ROOT]);
    setActiveWorkspaceForLayeredSettings('/ws1');
    await host.ready();

    await host.set('ext.notes.root', 'notes');
    expect(host.get('ext.notes.root')).toBe('notes');
    const file = parseUserSettings(
      JSON.parse(
        new TextDecoder().decode(
          await mocks.adapter.readFile('.pixuli/settings.json'),
        ),
      ),
    );
    expect(file['ext.notes.root']).toBe('notes');

    await host.set('ext.notes.root', undefined);
    expect(host.isSet('ext.notes.root')).toBe(false);
    await whenLayeredSettingsIdle();
  });

  it('rejects workspace writes without an active workspace', async () => {
    const host = createAppPluginSettingsHost();
    host.registerSchema('ext.notes', 'ext.notes', [ROOT]);
    await expect(host.set('ext.notes.root', 'x')).rejects.toThrow(
      /No active workspace/,
    );
  });

  it('routes machine-scope keys to the user layer and ignores them in the workspace file', async () => {
    await mocks.adapter.writeFile(
      '.pixuli/settings.json',
      new TextEncoder().encode(
        JSON.stringify({ schemaVersion: 1, 'ext.notes.device': 'hijack' }),
      ),
    );
    const host = createAppPluginSettingsHost();
    host.registerSchema('ext.notes', 'ext.notes', [DEVICE]);
    setActiveWorkspaceForLayeredSettings('/ws1');
    await host.ready();
    expect(host.get('ext.notes.device')).toBe('unknown');

    await host.set('ext.notes.device', 'mac');
    expect(mocks.patchUser).toHaveBeenCalledTimes(1);
    expect(host.get('ext.notes.device')).toBe('mac');
  });

  it('rejects unknown keys and invalid values', async () => {
    const host = createAppPluginSettingsHost();
    host.registerSchema('ext.notes', 'ext.notes', [ROOT]);
    await expect(host.set('ext.notes.nope', 'x')).rejects.toThrow(/Unknown/);
    await expect(host.set('ext.notes.root', 3)).rejects.toThrow(/Invalid/);
  });

  it('notifies subscribers when a schema is registered or removed', () => {
    const host = createAppPluginSettingsHost();
    let hits = 0;
    const off = host.subscribe(() => {
      hits += 1;
    });
    host.registerSchema('ext.notes', 'ext.notes', [ROOT]);
    host.unregisterSchema('ext.notes');
    host.unregisterSchema('ext.notes');
    off();
    expect(hits).toBe(2);
  });
});
