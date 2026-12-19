import { describe, expect, it } from 'vitest';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import { WORKSPACE_PATHS } from '../paths';
import {
  readWorkspaceSettings,
  writeWorkspaceSettings,
} from '../workspaceSettings';
import { parseUserSettings } from '../../settings';

async function readyAdapter(): Promise<MemoryWorkspaceAdapter> {
  const adapter = new MemoryWorkspaceAdapter();
  await adapter.pickRoot();
  return adapter;
}

describe('workspaceSettings', () => {
  it('returns empty settings and does not create a file when missing', async () => {
    const adapter = await readyAdapter();
    const file = await readWorkspaceSettings(adapter);
    expect(file.schemaVersion).toBe(1);
    expect(file['library.viewMode']).toBeUndefined();
    expect(await adapter.exists(WORKSPACE_PATHS.settings)).toBe(false);
  });

  it('round-trips workspace keys and drops application/machine keys on write', async () => {
    const adapter = await readyAdapter();
    await writeWorkspaceSettings(
      adapter,
      parseUserSettings({
        schemaVersion: 1,
        'app.theme': 'dark',
        'lanShare.deviceName': 'Mac',
        'library.viewMode': 'list',
      }),
    );
    const file = await readWorkspaceSettings(adapter);
    expect(file['library.viewMode']).toBe('list');
    expect(file['app.theme']).toBeUndefined();
    expect(file['lanShare.deviceName']).toBeUndefined();
    const raw = new TextDecoder().decode(
      await adapter.readFile(WORKSPACE_PATHS.settings),
    );
    expect(raw).not.toContain('app.theme');
    expect(raw).not.toContain('lanShare.deviceName');
  });

  it('treats malformed JSON as empty', async () => {
    const adapter = await readyAdapter();
    await adapter.writeFile(
      WORKSPACE_PATHS.settings,
      new TextEncoder().encode('{oops'),
    );
    const file = await readWorkspaceSettings(adapter);
    expect(file['library.viewMode']).toBeUndefined();
  });
});
