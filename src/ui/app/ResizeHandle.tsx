// The handle between the panel and the canvas, which resizes the panel's width. The parent
// decides the sign of the delta.
import { useEffect, useEffectEvent, useRef, type PointerEvent, type RefObject } from "react";

/** How far in px from the line's middle the handle takes a touch: 44 px across (`pages.md`, Touch). */
const TOUCH_REACH_PX = 22;

/**
 * What the panel and the canvas hold that acts on a press, and so takes a touch beside the line
 * itself. A slider is listed by its slot, because its track is no form control.
 */
const CONTROLS =
  'a, button, input, select, textarea, [data-slot="slider"], [data-line], [data-chart-node]';

type Props = {
  label: string;
  testId: string;
  /** Current width of the panel this handle controls, captured at drag start. */
  size: number;
  /** Receives the width at drag start and the pointer's horizontal delta since then. */
  onResize: (startSize: number, delta: number) => void;
};

/** Whether a touch lands within `TOUCH_REACH_PX` of `line`, but neither on it nor on a control. */
function isBesideLine(line: HTMLElement, touch: Touch): boolean {
  if (!(touch.target instanceof Element) || touch.target === line) return false;
  const { left, width } = line.getBoundingClientRect();
  const distance = Math.abs(touch.clientX - (left + width / 2));
  return distance <= TOUCH_REACH_PX && touch.target.closest(CONTROLS) === null;
}

/**
 * Drags the handle `line` by one finger that lands beside it (`isBesideLine()`), instead of
 * scrolling the panel or the canvas under the finger. A tap there stays a tap, because the drag
 * starts with the finger's first move.
 */
function useDragBesideLine(
  line: RefObject<HTMLDivElement | null>,
  size: number,
  onResize: Props["onResize"],
) {
  const readSize = useEffectEvent(() => size);
  const resize = useEffectEvent(onResize);

  useEffect(() => {
    const element = line.current;
    // The parent holds the line and what stands on both its sides. A popup over them stands
    // outside the parent, so it keeps its touches.
    const parent = element?.parentElement;
    if (!element || !parent) return;
    let start: { x: number; size: number } | null = null;
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const isAlone = event.touches.length === 1;
      start =
        touch && isAlone && isBesideLine(element, touch)
          ? { x: touch.clientX, size: readSize() }
          : null;
    };
    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!start || !touch) return;
      // A scroll that still glides from an earlier touch can't be stopped, so this touch goes on
      // scrolling and moves no handle.
      if (!event.cancelable) {
        start = null;
        return;
      }
      event.preventDefault();
      resize(start.size, touch.clientX - start.x);
    };
    parent.addEventListener("touchstart", handleTouchStart, { passive: true });
    parent.addEventListener("touchmove", handleTouchMove, { passive: false });
    return () => {
      parent.removeEventListener("touchstart", handleTouchStart);
      parent.removeEventListener("touchmove", handleTouchMove);
    };
  }, [line]);
}

export function ResizeHandle({ label, testId, size, onResize }: Props) {
  const line = useRef<HTMLDivElement>(null);
  useDragBesideLine(line, size, onResize);
  const drag = useRef<{ origin: number; size: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { origin: event.clientX, size };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !event.isPrimary) return;
    onResize(drag.current.size, event.clientX - drag.current.origin);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div
      ref={line}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      data-testid={testId}
      className="w-1 shrink-0 cursor-col-resize touch-none bg-border transition-colors select-none hover:bg-ring"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
