import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSyncTimingLog } from '../syncTiming';

describe('createSyncTimingLog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('records phases and logs with [pixuli.sync] prefix', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const timing = createSyncTimingLog('test');
    timing.mark('a', { n: 1 });
    timing.mark('b');
    const done = timing.done({ ok: true });

    expect(done.phases.a).toBeGreaterThanOrEqual(0);
    expect(done.phases.b).toBeGreaterThanOrEqual(0);
    expect(done.totalMs).toBeGreaterThanOrEqual(done.phases.a + done.phases.b);
    expect(
      info.mock.calls.some(
        call =>
          typeof call[0] === 'string' &&
          call[0].startsWith('[pixuli.sync] test.'),
      ),
    ).toBe(true);
  });
});
