// The chart opens at 100 %; `−` and `+` step by 1.25 between 25 % and 200 % (`chart.md`, Zoom and
// highlight).
import { useState } from "react";
import { clamp } from "@/lib/utils";

const ZOOM = { min: 0.25, max: 2, step: 1.25 } as const;

/** The scale one click of `+` (1) or `−` (-1) leads to from `scale`, within 25 % and 200 %. */
export function zoomStep(scale: number, direction: 1 | -1): number {
  const next = direction > 0 ? scale * ZOOM.step : scale / ZOOM.step;
  return clamp(next, ZOOM.min, ZOOM.max);
}

/** The chart's scale, with what `+`, `−`, and `100%` do. */
export type Zoom = {
  scale: number;
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
};

/** The chart's zoom, at 100 % until the learner zooms. */
export function useZoom(): Zoom {
  const [scale, setScale] = useState(1);
  return {
    scale,
    zoomIn: () => setScale((current) => zoomStep(current, 1)),
    zoomOut: () => setScale((current) => zoomStep(current, -1)),
    reset: () => setScale(1),
  };
}
