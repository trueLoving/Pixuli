import { describe, expect, it } from 'vitest';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import { WORKSPACE_PATHS } from '../paths';
import { encodeJson } from '../utils';
import {
  isSafePluginDataId,
  readWorkspacePluginData,
  readWorkspacePlugins,
  workspacePluginDataPath,
  writeWorkspacePluginData,
  writeWorkspacePlugins,
} from '../workspacePlugins';

async function readyAdapter(): Promise<MemoryWorkspaceAdapter> {
  const adapter = new MemoryWorkspaceAdapter();
  await adapter.pickRoot();
  return adapter;
}

describe('workspacePlugins', () => {
  it('returns null when plugins.json is missing', async () => {
    const adapter = await readyAdapter();
    expect(await readWorkspacePlugins(adapter)).toBeNull();
  });

  it('round-trips a sorted, deduped enabled list', async () => {
    const adapter = await readyAdapter();
    await writeWorkspacePlugins(adapter, ['ext.b', 'ext.a', 'ext.b']);
    expect(await readWorkspacePlugins(adapter)).toEqual(['ext.a', 'ext.b']);
  });

  it('treats malformed plugins.json as empty', async () => {
    const adapter = await readyAdapter();
    await adapter.writeFile(
      WORKSPACE_PATHS.plugins,
      new TextEncoder().encode('{oops'),
    );
    expect(await readWorkspacePlugins(adapter)).toEqual([]);

    await adapter.writeFile(
      WORKSPACE_PATHS.plugins,
      encodeJson({ enabled: ['ext.a', 3, '', 'ext.a'] }),
    );
    expect(await readWorkspacePlugins(adapter)).toEqual(['ext.a']);
  });

  it('stores plugin data under .pixuli/plugins/<id>/data.json', async () => {
    const adapter = await readyAdapter();
    expect(await readWorkspacePluginData(adapter, 'ext.a')).toBeNull();
    await writeWorkspacePluginData(adapter, 'ext.a', { theme: 'dark' });
    expect(await adapter.exists('.pixuli/plugins/ext.a/data.json')).toBe(true);
    expect(await readWorkspacePluginData(adapter, 'ext.a')).toEqual({
      theme: 'dark',
    });
  });

  it('rejects plugin ids that escape the data dir', () => {
    for (const id of ['', '.', '..', 'a/b', 'a\\b', '../x']) {
      expect(isSafePluginDataId(id)).toBe(false);
      expect(() => workspacePluginDataPath(id)).toThrow();
    }
    expect(isSafePluginDataId('ext.example-kind')).toBe(true);
  });
});
