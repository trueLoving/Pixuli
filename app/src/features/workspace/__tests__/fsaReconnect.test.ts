import { describe, expect, it } from 'vitest';
import {
  buildReconnectHint,
  classifyFsaAccessError,
  isFolderGrantRootPath,
  isFsaRootPath,
  isSafRootPath,
} from '../fsaReconnect';

describe('fsaReconnect', () => {
  it('detects fsa and saf root paths', () => {
    expect(isFsaRootPath('fsa://abc')).toBe(true);
    expect(isFsaRootPath('opfs://abc')).toBe(false);
    expect(isSafRootPath('mobile-saf://x')).toBe(true);
    expect(isFolderGrantRootPath('mobile-saf://x')).toBe(true);
    expect(isFolderGrantRootPath('mobile://x')).toBe(false);
  });

  it('classifies permission and missing-handle errors', () => {
    expect(classifyFsaAccessError('Folder permission denied')).toBe(
      'permission',
    );
    expect(classifyFsaAccessError('Folder permission query timed out')).toBe(
      'permission',
    );
    expect(
      classifyFsaAccessError(
        'Connected folder handle not found; pick the folder again',
      ),
    ).toBe('missing_handle');
    expect(classifyFsaAccessError('disk full')).toBeNull();
  });

  it('builds reconnect hint for FSA and SAF access failures', () => {
    expect(
      buildReconnectHint('fsa://id', 'Photos', 'Folder permission denied'),
    ).toEqual({
      rootPath: 'fsa://id',
      folderLabel: 'Photos',
      reason: 'permission',
    });
    expect(
      buildReconnectHint('mobile-saf://id', 'DCIM', 'Folder permission denied'),
    ).toEqual({
      rootPath: 'mobile-saf://id',
      folderLabel: 'DCIM',
      reason: 'permission',
    });
    expect(
      buildReconnectHint('opfs://id', 'Photos', 'Folder permission denied'),
    ).toBeNull();
  });
});
