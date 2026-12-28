import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  syncActionLabel,
  syncPhaseLabel,
} from '../syncActivityLabels';

describe('syncActivityLabels', () => {
  const t = (key: string) => key;

  it('formats bytes', () => {
    expect(formatBytes(undefined)).toBe('');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  it('maps action and phase labels', () => {
    expect(syncActionLabel('upload', t)).toBe('workspace.syncActionUpload');
    expect(syncActionLabel('metadata', t)).toBe('workspace.syncActionMetadata');
    expect(syncPhaseLabel('negotiate', t)).toBe('workspace.syncPhaseNegotiate');
    expect(syncPhaseLabel('push', t)).toBe('workspace.syncPhasePush');
  });
});
