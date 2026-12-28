import { describe, expect, it } from 'vitest';
import { createLocalVault } from '../localVault';
import { MemoryWorkspaceAdapter } from '../memoryAdapter';
import {
  readLatestCheckpointMeta,
  restoreLatestSyncCheckpoint,
  writeLatestSyncCheckpoint,
} from '../syncCheckpoint';

describe('syncCheckpoint', () => {
  it('writes latest checkpoint and restores modified / local-only drift', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.importFile(new Uint8Array([1, 2, 3]), 'images/a.jpg', {
      name: 'a.jpg',
      syncState: 'synced',
      remotePath: 'images/a.jpg',
      bindingId: 'b1',
    });
    await vault.importFile(new Uint8Array([4, 5]), 'root.txt', {
      name: 'root.txt',
      syncState: 'synced',
      remotePath: 'root.txt',
      bindingId: 'b1',
    });

    const { meta, phasesMs, clearMode, adapterKind } =
      await writeLatestSyncCheckpoint(vault, {
        bindingId: 'b1',
        treeRevision: 'tree-1',
      });
    expect(meta.fileCount).toBe(2);
    expect(clearMode).toBe('removeDir');
    expect(adapterKind).toBe('desktop');
    expect(phasesMs).toMatchObject({
      list: expect.any(Number),
      clearPrevious: expect.any(Number),
      copyFiles: expect.any(Number),
      writeMeta: expect.any(Number),
    });
    expect(await readLatestCheckpointMeta(adapter)).toMatchObject({
      treeRevision: 'tree-1',
      fileCount: 2,
    });

    // 第二次：增量 prune，应清掉 orphan，且未变文件可跳过拷贝
    await adapter.writeFile(
      '.pixuli/checkpoints/latest/files/orphan.bin',
      new Uint8Array([8]),
    );
    const second = await writeLatestSyncCheckpoint(vault, {
      bindingId: 'b1',
      treeRevision: 'tree-2',
    });
    expect(second.clearMode).toBe('prune');
    expect(
      await adapter.exists('.pixuli/checkpoints/latest/files/orphan.bin'),
    ).toBe(false);
    expect(await readLatestCheckpointMeta(adapter)).toMatchObject({
      treeRevision: 'tree-2',
      fileCount: 2,
    });

    await adapter.writeFile('images/a.jpg', new Uint8Array([9, 9, 9]));
    await vault.updateMetadata('images/a.jpg', { name: 'changed' });
    await vault.importFile(new Uint8Array([7]), 'only-local.jpg', {
      syncState: 'local-only',
    });

    const result = await restoreLatestSyncCheckpoint(vault);
    expect(result.removed).toBe(1);
    expect(result.restored).toBe(2);
    expect(await vault.getByPath('only-local.jpg')).toBeNull();
    expect((await vault.getByPath('images/a.jpg'))?.name).toBe('a.jpg');
    expect(await adapter.readFile('images/a.jpg')).toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it('skips unchanged blobs on incremental checkpoint write', async () => {
    const adapter = new MemoryWorkspaceAdapter('desktop');
    await adapter.pickRoot();
    const vault = createLocalVault(adapter);
    await vault.open();

    await vault.importFile(new Uint8Array([1, 2, 3]), 'a.bin', {
      syncState: 'synced',
    });
    await vault.importFile(new Uint8Array([4, 5, 6, 7]), 'b.bin', {
      syncState: 'synced',
    });
    await writeLatestSyncCheckpoint(vault);

    const before = await adapter.readFile(
      '.pixuli/checkpoints/latest/files/a.bin',
    );
    // 污染 checkpoint 中未变文件：若错误地重新拷贝会被覆盖；增量应跳过
    await adapter.writeFile(
      '.pixuli/checkpoints/latest/files/a.bin',
      new Uint8Array([9, 9, 9]),
    );

    await vault.updateMetadata('b.bin', { description: 'touched' });
    const third = await writeLatestSyncCheckpoint(vault);
    expect(third.clearMode).toBe('prune');
    // a 未变 → 跳过拷贝，污染字节仍在；b 元数据变了 → 会重拷（内容同）
    expect(
      await adapter.readFile('.pixuli/checkpoints/latest/files/a.bin'),
    ).toEqual(new Uint8Array([9, 9, 9]));
    expect(
      await adapter.readFile('.pixuli/checkpoints/latest/files/b.bin'),
    ).toEqual(new Uint8Array([4, 5, 6, 7]));
    expect(before).toEqual(new Uint8Array([1, 2, 3]));
  });
});
