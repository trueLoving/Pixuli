import { beforeEach, describe, expect, it, vi } from 'vitest';

const deleteFsaDirectoryHandle = vi.fn();
const mobileDeleteWorkspace = vi.fn();

vi.mock('@/platforms/web/fsaWorkspaceFs', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/platforms/web/fsaWorkspaceFs')>();
  return {
    ...actual,
    deleteFsaDirectoryHandle,
    parseFsaRootPath: actual.parseFsaRootPath,
  };
});

vi.mock('@/platforms/mobile/mobileWorkspaceFs', async importOriginal => {
  const actual =
    await importOriginal<
      typeof import('@/platforms/mobile/mobileWorkspaceFs')
    >();
  return {
    ...actual,
    mobileDeleteWorkspace,
  };
});

describe('cleanupDetachedWorkspaceRoot', () => {
  beforeEach(() => {
    deleteFsaDirectoryHandle.mockReset();
    mobileDeleteWorkspace.mockReset();
    deleteFsaDirectoryHandle.mockResolvedValue(undefined);
    mobileDeleteWorkspace.mockResolvedValue(undefined);
  });

  it('deletes mobile sandbox data and ignores SAF roots', async () => {
    const { cleanupDetachedWorkspaceRoot } = await import(
      '../workspaceSetupService'
    );
    await cleanupDetachedWorkspaceRoot('mobile://ws-1');
    expect(mobileDeleteWorkspace).toHaveBeenCalledWith('ws-1');
    expect(deleteFsaDirectoryHandle).not.toHaveBeenCalled();

    mobileDeleteWorkspace.mockClear();
    await cleanupDetachedWorkspaceRoot(
      'mobile-saf://content%3A%2F%2Ftree%2Fpixuli',
    );
    expect(mobileDeleteWorkspace).not.toHaveBeenCalled();
    expect(deleteFsaDirectoryHandle).not.toHaveBeenCalled();
  });

  it('clears FSA handle without touching mobile sandbox', async () => {
    const { cleanupDetachedWorkspaceRoot } = await import(
      '../workspaceSetupService'
    );
    await cleanupDetachedWorkspaceRoot('fsa://handle-1');
    expect(deleteFsaDirectoryHandle).toHaveBeenCalledWith('handle-1');
    expect(mobileDeleteWorkspace).not.toHaveBeenCalled();
  });
});
