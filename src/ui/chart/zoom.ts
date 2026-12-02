// The chart opens at 100 %; `−` and `+` step by 1.25 between 25 % and 200 %, and Ctrl with the
// wheel over the chart zooms it about the pointer (`chart.md`, Zoom and highlight).
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { clamp } from "@/lib/utils";

const ZOOM = { min: 0.25, max: 2, step: 1.25 } as const;

/**
 * The wheel's distance in px that zooms by one step, as one notch of a mouse wheel reports it in
 * Chromium, so a notch zooms as far as one click of `+` or `−`.
 */
const WHEEL_STEP_PX = 100;

/** The px that one unit of a wheel event's `deltaY` stands for, by its `deltaMode`. */
const WHEEL_UNIT_PX: Record<number, number> = {
  0: 1, // `DOM_DELTA_PIXEL`
  1: 40, // `DOM_DELTA_LINE`
  2: 800, // `DOM_DELTA_PAGE`
};

/** The scale one click of `+` (1) or `−` (-1) leads to from `scale`, within 25 % and 200 %. */
export function zoomStep(scale: number, direction: 1 | -1): number {
  const next = direction > 0 ? scale * ZOOM.step : scale / ZOOM.step;
  return clamp(next, ZOOM.min, ZOOM.max);
}

/**
 * The scale a wheel event leads to from `scale`, within 25 % and 200 %: a wheel turned away from
 * the learner (a negative `deltaY`) zooms in, by one step per notch.
 */
export function wheelScale(scale: number, event: Pick<WheelEvent, "deltaY" | "deltaMode">): number {
  const unit = WHEEL_UNIT_PX[event.deltaMode] ?? 1;
  return clamp(scale * ZOOM.step ** ((-event.deltaY * unit) / WHEEL_STEP_PX), ZOOM.min, ZOOM.max);
}

/** The chart's scale, with what `+`, `−`, `100%`, and Ctrl with the wheel do. */
export type Zoom = {
  scale: number;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  wheel: (event: WheelEvent) => void;
};

/** The chart's zoom, at 100 % until the learner zooms. */
export function useZoom(): Zoom {
  const [scale, setScale] = useState(1);
  return {
    scale,
    zoomIn: () => setScale((current) => zoomStep(current, 1)),
    zoomOut: () => setScale((current) => zoomStep(current, -1)),
    reset: () => setScale(1),
    wheel: (event) => setScale((current) => wheelScale(current, event)),
  };
}

/** Where the scaled chart stands in the scroll area's content, in px. */
export type Placement = {
  scale: number;
  /** The space left of the chart, which centers it. */
  left: number;
  /** The space above the chart, which the overlay keeps. */
  top: number;
};

/** A point of the chart in unscaled px, and the point of the scroll area's view that shows it. */
type Anchor = { chartX: number; chartY: number; viewX: number; viewY: number };

/**
 * Ctrl with the wheel over the chart's `area`, the run bar over it included, zooms through `wheel`
 * instead of zooming the page, and the `scroller` keeps the point under the pointer in place as
 * the chart takes its new scale.
 */
export function useWheelZoom(
  area: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLDivElement | null>,
  wheel: Zoom["wheel"],
  placement: Placement,
) {
  // What the scroll area shows now, and the point to keep under the pointer once it rerenders.
  const shown = useRef(placement);
  const anchor = useRef<Anchor | null>(null);
  const zoomBy = useEffectEvent(wheel);

  useLayoutEffect(() => {
    const element = scroller.current;
    const kept = anchor.current;
    if (element && kept) {
      const { scale, left, top } = placement;
      element.scrollTo({
        left: left + kept.chartX * scale - kept.viewX,
        top: top + kept.chartY * scale - kept.viewY,
        behavior: "instant",
      });
    }
    anchor.current = null;
    shown.current = placement;
  });

  useEffect(() => {
    const target = area.current;
    if (!target) return;
    const onWheel = (event: WheelEvent) => {
      const element = scroller.current;
      if (!event.ctrlKey || !element) return;
      event.preventDefault();
      const { scale, left, top } = shown.current;
      // A wheel at 25 % or 200 % renders nothing, so it leaves no point for a later render.
      if (wheelScale(scale, event) === scale) return;
      const box = element.getBoundingClientRect();
      const viewX = event.clientX - box.left;
      const viewY = event.clientY - box.top;
      anchor.current = {
        chartX: (element.scrollLeft + viewX - left) / scale,
        chartY: (element.scrollTop + viewY - top) / scale,
        viewX,
        viewY,
      };
      zoomBy(event);
    };
    target.addEventListener("wheel", onWheel, { passive: false });
    return () => target.removeEventListener("wheel", onWheel);
  }, [area, scroller]);
}
