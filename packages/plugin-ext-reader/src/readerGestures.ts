export const READER_SCALE_MIN = 0.4;
export const READER_SCALE_MAX = 3;
export const READER_TAP_MOVE_PX = 10;
export const READER_TAP_MS = 350;

export function clampReaderScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.min(
    READER_SCALE_MAX,
    Math.max(READER_SCALE_MIN, Number(scale.toFixed(2))),
  );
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

export function parsePageDraft(raw: string, total: number): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const page = Number(trimmed);
  if (!Number.isFinite(page)) return null;
  if (total <= 0) return 1;
  return Math.min(Math.max(Math.floor(page), 1), total);
}
