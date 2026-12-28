import {
  useEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
} from 'react';

export function useNoteLongPress(onLongPress?: () => void) {
  const callbackRef = useRef(onLongPress);
  callbackRef.current = onLongPress;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const triggeredRef = useRef(false);

  const cancel = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
  };

  useEffect(
    () => () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    },
    [],
  );

  const trigger = () => {
    cancel();
    if (triggeredRef.current) return;
    triggeredRef.current = true;
    callbackRef.current?.();
  };

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      cancel();
      triggeredRef.current = false;
      if (!callbackRef.current || event.pointerType === 'mouse') return;
      startRef.current = { x: event.clientX, y: event.clientY };
      timerRef.current = setTimeout(trigger, 500);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const start = startRef.current;
      if (
        start &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10
      ) {
        cancel();
      }
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu(event: MouseEvent<HTMLElement>) {
      if (!callbackRef.current) return;
      event.preventDefault();
      trigger();
    },
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      // 阻止长按松手后产生的兼容点击落到新打开的菜单上
      if (triggeredRef.current && event.cancelable) {
        event.preventDefault();
      }
    },
    consumeClick(event: MouseEvent<HTMLElement>): boolean {
      // 键盘触发的 click detail 为 0，不应被上一次长按吞掉
      if (triggeredRef.current && event.detail !== 0) {
        triggeredRef.current = false;
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      triggeredRef.current = false;
      return false;
    },
  };
}
