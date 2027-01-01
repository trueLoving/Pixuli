import { describe, expect, it } from 'vitest';
import {
  clampReaderFitScale,
  clampReaderScale,
  isReaderTap,
  parsePageDraft,
  pinchDistance,
  readerSwipeDirection,
  readerTapZone,
} from '../readerGestures';

describe('reader gestures', () => {
  it('clamps zoom into the readable range', () => {
    expect(clampReaderScale(0.1)).toBe(0.4);
    expect(clampReaderScale(9)).toBe(3);
    expect(clampReaderScale(1.234)).toBe(1.23);
  });

  it('lets a fitted page shrink below the manual zoom floor', () => {
    expect(clampReaderFitScale(0.18)).toBe(0.18);
    expect(clampReaderFitScale(9)).toBe(3);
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

  it('reads a horizontal swipe as a page turn', () => {
    expect(
      readerSwipeDirection({
        startX: 180,
        startY: 40,
        endX: 80,
        endY: 48,
        elapsedMs: 180,
      }),
    ).toBe('next');
    expect(
      readerSwipeDirection({
        startX: 40,
        startY: 40,
        endX: 140,
        endY: 36,
        elapsedMs: 180,
      }),
    ).toBe('prev');
    expect(
      readerSwipeDirection({
        startX: 40,
        startY: 40,
        endX: 50,
        endY: 140,
        elapsedMs: 180,
      }),
    ).toBeNull();
  });

  it('splits page taps into previous, center, and next zones', () => {
    expect(readerTapZone(10, 0, 100)).toBe('prev');
    expect(readerTapZone(50, 0, 100)).toBe('center');
    expect(readerTapZone(90, 0, 100)).toBe('next');
  });

  it('parses page jump drafts only after commit', () => {
    expect(parsePageDraft('12', 40)).toBe(12);
    expect(parsePageDraft('99', 40)).toBe(40);
    expect(parsePageDraft('', 40)).toBeNull();
    expect(parsePageDraft('x', 40)).toBeNull();
  });
});
