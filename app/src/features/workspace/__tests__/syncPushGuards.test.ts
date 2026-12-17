import { describe, expect, it } from 'vitest';
import {
  hasPushableVaultEntries,
  shouldSkipEmptyPush,
} from '../syncPushGuards';

describe('syncPushGuards', () => {
  it('detects live files as pushable', () => {
    expect(hasPushableVaultEntries([{ deletedAt: undefined }])).toBe(true);
  });

  it('detects tombstones with remotePath or pending-push', () => {
    expect(
      hasPushableVaultEntries([
        { deletedAt: '2024-01-01', remotePath: 'a.jpg' },
      ]),
    ).toBe(true);
    expect(
      hasPushableVaultEntries([
        { deletedAt: '2024-01-01', syncState: 'pending-push' },
      ]),
    ).toBe(true);
    expect(hasPushableVaultEntries([{ deletedAt: '2024-01-01' }])).toBe(false);
  });

  it('skips empty push only when nothing pushable and pendingPush is 0', () => {
    expect(shouldSkipEmptyPush(false, 0)).toBe(true);
    expect(shouldSkipEmptyPush(true, 0)).toBe(false);
    expect(shouldSkipEmptyPush(false, 2)).toBe(false);
  });
});
