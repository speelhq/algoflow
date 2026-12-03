// The chart opens at 100 %; `−` and `+` step by 1.25 between 25 % and 200 % about the canvas's
// center, and Ctrl with the wheel or a pinch over the chart zooms it about the pointer or the
// pinch's center (`chart.md`, Zoom and highlight).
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

/** Where the scaled chart stands in the scroll area's content, in px. */
export type Placement = {
  scale: number;
  /** The space left of the chart, which centers it. */
  left: number;
  /** The space above the chart, which the overlay keeps. */
  top: number;
};

/** A point of the scroll area's view, in px from its top left. */
type ViewPoint = { viewX: number; viewY: number };

/** A point of the chart in unscaled px, and the point of the scroll area's view that shows it. */
type Anchor = ViewPoint & { chartX: number; chartY: number };

/** Zooms the chart to the scale that `newScale` gives from the current one, about `point`. */
type ZoomAbout = (point: ViewPoint, newScale: (scale: number) => number) => void;

/** The chart's placement, with what `+`, `−`, and `100%` do. */
export type Zoom = {
  placement: Placement;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
  zoomAbout: ZoomAbout;
};

/**
 * The chart's zoom, at 100 % until the learner zooms, placed in the `scroller`'s content by
 * `place`. Each zoom keeps the chart's point at the given point of the view, so `+`, `−`, and
 * `100%` keep the view's center in place.
 */
export function useZoom(
  scroller: RefObject<HTMLDivElement | null>,
  place: (scale: number) => Placement,
): Zoom {
  const [scale, setScale] = useState(1);
  const placement = place(scale);
  // What the scroll area shows now, and the point to keep in the view once it rerenders.
  const shown = useRef(placement);
  const anchor = useRef<Anchor | null>(null);

  useLayoutEffect(() => {
    const element = scroller.current;
    const kept = anchor.current;
    if (element && kept) {
      const { left, top } = placement;
      element.scrollTo({
        left: left + kept.chartX * scale - kept.viewX,
        top: top + kept.chartY * scale - kept.viewY,
        behavior: "instant",
      });
    }
    anchor.current = null;
    shown.current = placement;
  });

  const zoomAbout: ZoomAbout = (point, newScale) => {
    const element = scroller.current;
    if (!element) return;
    const { scale: from, left, top } = shown.current;
    // A zoom that keeps the scale renders nothing, so it leaves no point for a later render.
    if (newScale(from) === from) return;
    anchor.current = {
      chartX: (element.scrollLeft + point.viewX - left) / from,
      chartY: (element.scrollTop + point.viewY - top) / from,
      ...point,
    };
    setScale(newScale);
  };

  const zoomAboutCenter = (newScale: (scale: number) => number) => {
    const element = scroller.current;
    if (!element) return;
    zoomAbout({ viewX: element.clientWidth / 2, viewY: element.clientHeight / 2 }, newScale);
  };

  return {
    placement,
    zoomIn: () => zoomAboutCenter((current) => zoomStep(current, 1)),
    zoomOut: () => zoomAboutCenter((current) => zoomStep(current, -1)),
    reset: () => zoomAboutCenter(() => 1),
    zoomAbout,
  };
}

/**
 * Ctrl with the wheel over the chart's `area`, the run bar over it included, zooms the chart
 * about the pointer instead of zooming the page.
 */
export function useWheelZoom(
  area: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLDivElement | null>,
  zoomAbout: ZoomAbout,
) {
  const zoomAboutPointer = useEffectEvent(zoomAbout);

  useEffect(() => {
    const target = area.current;
    if (!target) return;
    const onWheel = (event: WheelEvent) => {
      const element = scroller.current;
      if (!event.ctrlKey || !element) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      zoomAboutPointer(
        { viewX: event.clientX - box.left, viewY: event.clientY - box.top },
        (current) => wheelScale(current, event),
      );
    };
    target.addEventListener("wheel", onWheel, { passive: false });
    return () => target.removeEventListener("wheel", onWheel);
  }, [area, scroller]);
}

/** The distance between two touches and their midpoint, in client px. */
function toPinch(touches: TouchList): { distance: number; x: number; y: number } | undefined {
  const [a, b] = [touches[0], touches[1]];
  if (touches.length !== 2 || !a || !b) return undefined;
  return {
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
  };
}

/**
 * A pinch of two fingers over the chart's `area` zooms the chart about the pinch's center, by the
 * ratio of the fingers' distance to their distance at the last move, instead of zooming the page.
 */
export function usePinchZoom(
  area: RefObject<HTMLDivElement | null>,
  scroller: RefObject<HTMLDivElement | null>,
  zoomAbout: ZoomAbout,
) {
  const zoomAboutPinch = useEffectEvent(zoomAbout);

  useEffect(() => {
    const target = area.current;
    if (!target) return;
    let last: number | undefined;
    const onTouch = (event: TouchEvent) => {
      const pinch = toPinch(event.touches);
      const element = scroller.current;
      if (!pinch || !element) {
        last = undefined;
        return;
      }
      // A second finger after a scroll has begun can't stop it, so the scroll goes on unzoomed.
      if (!event.cancelable) {
        last = undefined;
        return;
      }
      // Two fingers neither scroll the canvas nor zoom the page.
      event.preventDefault();
      const from = last;
      last = pinch.distance;
      if (event.type !== "touchmove" || from === undefined || from === 0) return;
      const box = element.getBoundingClientRect();
      zoomAboutPinch({ viewX: pinch.x - box.left, viewY: pinch.y - box.top }, (current) =>
        clamp((current * pinch.distance) / from, ZOOM.min, ZOOM.max),
      );
    };
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
      target.addEventListener(type, onTouch, { passive: false });
    }
    return () => {
      for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) {
        target.removeEventListener(type, onTouch);
      }
    };
  }, [area, scroller]);
}
