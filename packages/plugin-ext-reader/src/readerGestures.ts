export const READER_SCALE_MIN = 0.4;
export const READER_SCALE_MAX = 3;
export const READER_TAP_MOVE_PX = 10;
export const READER_TAP_MS = 350;
export const READER_SWIPE_PX = 48;
export const READER_SWIPE_MS = 700;
export const READER_TAP_ZONE_RATIO = 0.28;

export function clampReaderScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(
    READER_SCALE_MAX,
    Math.max(READER_SCALE_MIN, Number(scale.toFixed(2))),
  );
}

export function clampReaderFitScale(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.min(READER_SCALE_MAX, Math.max(0.05, Number(scale.toFixed(3))));
}

export function pinchDistance(
  a: { clientX: number; clientY: number },
  b: { clientX: number; clientY: number },
): number {
  const dx = a.clientX - b.clientX;
  const dy = a.clientY - b.clientY;
  return Math.hypot(dx, dy);
}

export function isReaderTap(input: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  elapsedMs: number;
  moved: boolean;
}): boolean {
  if (input.moved) return false;
  if (input.elapsedMs > READER_TAP_MS) return false;
  const dx = input.endX - input.startX;
  const dy = input.endY - input.startY;
  return Math.hypot(dx, dy) <= READER_TAP_MOVE_PX;
}

export function readerSwipeDirection(input: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  elapsedMs: number;
}): 'prev' | 'next' | null {
  if (input.elapsedMs > READER_SWIPE_MS) return null;
  const dx = input.endX - input.startX;
  const dy = input.endY - input.startY;
  if (Math.abs(dx) < READER_SWIPE_PX) return null;
  if (Math.abs(dx) < Math.abs(dy) * 1.2) return null;
  return dx < 0 ? 'next' : 'prev';
}

export function readerTapZone(
  clientX: number,
  left: number,
  width: number,
): 'prev' | 'center' | 'next' {
  if (width <= 0) return 'center';
  const ratio = (clientX - left) / width;
  if (ratio <= READER_TAP_ZONE_RATIO) return 'prev';
  if (ratio >= 1 - READER_TAP_ZONE_RATIO) return 'next';
  return 'center';
}

export function parsePageDraft(raw: string, total: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const page = Number(trimmed);
  if (!Number.isFinite(page)) return null;
  if (total <= 0) return 1;
  return Math.min(Math.max(Math.floor(page), 1), total);
}
