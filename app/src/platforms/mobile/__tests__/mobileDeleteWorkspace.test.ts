import { beforeEach, describe, expect, it, vi } from 'vitest';

const rmdir = vi.fn();

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Filesystem: { rmdir },
}));

describe('mobileDeleteWorkspace', () => {
  beforeEach(() => {
    rmdir.mockReset();
    rmdir.mockResolvedValue(undefined);
  });

  it('recursively removes Directory.Data/workspaces/<id>', async () => {
    const { mobileDeleteWorkspace } = await import('../mobileWorkspaceFs');
    await mobileDeleteWorkspace('abc-123');
    expect(rmdir).toHaveBeenCalledWith({
      path: 'workspaces/abc-123',
      directory: 'DATA',
      recursive: true,
    });
  });

  it('treats missing directory as success', async () => {
    rmdir.mockRejectedValueOnce(new Error('Directory does not exist'));
    const { mobileDeleteWorkspace } = await import('../mobileWorkspaceFs');
    await expect(mobileDeleteWorkspace('gone')).resolves.toBeUndefined();
  });
});
