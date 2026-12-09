import { describe, expect, it } from 'vitest';
import {
  formatMobileSafRootPath,
  isMobileSafRootPath,
  parseMobileSafRootPath,
} from '../safWorkspaceFs';

describe('safWorkspaceFs paths (D2.12)', () => {
  it('formats and parses SAF tree URIs in root paths', () => {
    const uri =
      'content://com.android.externalstorage.documents/tree/primary%3APixuli';
    const root = formatMobileSafRootPath(uri);
    expect(root.startsWith('mobile-saf://')).toBe(true);
    expect(parseMobileSafRootPath(root)).toBe(uri);
    expect(isMobileSafRootPath(root)).toBe(true);
  });

  it('rejects non-SAF roots', () => {
    expect(parseMobileSafRootPath('mobile://abc')).toBeNull();
    expect(parseMobileSafRootPath('mobile-saf://')).toBeNull();
    expect(isMobileSafRootPath('fsa://x')).toBe(false);
  });
});
