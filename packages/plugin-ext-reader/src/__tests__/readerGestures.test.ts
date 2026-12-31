import { describe, expect, it } from 'vitest';
import {
  clampReaderScale,
  isReaderTap,
  parsePageDraft,
  pinchDistance,
} from '../readerGestures';

describe('reader gestures', () => {
  it('clamps zoom into the readable range', () => {
    expect(clampReaderScale(0.1)).toBe(0.4);
    expect(clampReaderScale(9)).toBe(3);
    expect(clampReaderScale(1.234)).toBe(1.23);
  });

  it('measures pinch distance', () => {
    expect(
      pinchDistance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 }),
    ).toBe(5);
  });

  it('treats a short still press as a tap', () => {
    expect(
      isReaderTap({
        startX: 10,
        startY: 10,
        endX: 12,
        endY: 11,
        elapsedMs: 120,
        moved: false,
      }),
    ).toBe(true);
    expect(
      isReaderTap({
        startX: 10,
        startY: 10,
        endX: 40,
        endY: 10,
        elapsedMs: 120,
        moved: true,
      }),
    ).toBe(false);
  });

  it('parses page jump drafts only after commit', () => {
    expect(parsePageDraft('12', 40)).toBe(12);
    expect(parsePageDraft('99', 40)).toBe(40);
    expect(parsePageDraft('', 40)).toBeNull();
    expect(parsePageDraft('x', 40)).toBeNull();
  });
});
