// How the canvas scrolls: it makes room for the editor on the edited chart node's right and
// shows it, it keeps the current chart node of a run in view, and a drag on its empty part
// scrolls it.
import { useEffect, useLayoutEffect, type RefObject } from "react";
import type { ChartNodeId } from "@/lang/types";

/** The widths in px that decide the editor's room on the canvas. */
type Widths = {
  /** The width of the canvas that shows at once. */
  canvasWidth: number;
  /** The width of the canvas's content: the chart and the space that centers it. */
  contentWidth: number;
  /** The width the content needs to show the open editor; null while no editor is open. */
  widthForEditor: number | null;
};

/**
 * Adds room for the open editor where the content lacks it, and scrolls the canvas to show the
 * editor. Returns the width added to the content.
 */
export function useEditorRoom(scroller: RefObject<HTMLDivElement | null>, widths: Widths): number {
  const { canvasWidth, contentWidth, widthForEditor } = widths;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || widthForEditor === null) return;
    const short = widthForEditor - (element.scrollLeft + canvasWidth);
    if (short > 0) element.scrollBy({ left: short, behavior: "instant" });
  }, [scroller, widthForEditor, canvasWidth]);
  return widthForEditor === null ? 0 : Math.max(0, widthForEditor - contentWidth);
}

/** Scrolls the current chart node of a run into view whenever it changes. */
export function useScrollToCurrent(
  svg: RefObject<SVGSVGElement | null>,
  current: ChartNodeId | null,
) {
  useEffect(() => {
    if (current === null) return;
    const node = svg.current?.querySelector(`[data-chart-node="${current}"]`);
    node?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [svg, current]);
}

/**
 * A mouse drag that starts on the empty canvas scrolls it with the pointer (`chart.md`, Zoom and
 * highlight). The empty canvas is every part of the scroller's content outside the chart nodes of
 * `svg` and the `controls` layer of connectors, menus, and messages. A press on a scroll bar
 * targets the scroller itself, so it never starts a drag, whether the scroll bar takes room or
 * overlays the content. A touch or pen drag scrolls the canvas as the browser scrolls any page, so
 * handling it here too would scroll the canvas twice.
 */
export function useDragToScroll(
  scroller: RefObject<HTMLDivElement | null>,
  svg: RefObject<SVGSVGElement | null>,
  controls: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const isEmptyCanvas = (target: EventTarget | null) =>
      target instanceof Element &&
      target !== element &&
      !controls.current?.contains(target) &&
      !(svg.current?.contains(target) && target.closest("[data-chart-node]"));
    const handlePointerDown = (down: PointerEvent) => {
      if (down.pointerType !== "mouse" || down.button !== 0 || !isEmptyCanvas(down.target)) return;
      // Keeps the press from selecting the chart's texts as the pointer moves.
      down.preventDefault();
      element.setPointerCapture(down.pointerId);
      const start = { x: down.clientX, y: down.clientY };
      const scrolled = { left: element.scrollLeft, top: element.scrollTop };
      const handlePointerMove = (move: PointerEvent) => {
        if (move.pointerId !== down.pointerId) return;
        element.scrollTo({
          left: scrolled.left - (move.clientX - start.x),
          top: scrolled.top - (move.clientY - start.y),
          behavior: "instant",
        });
      };
      // The capture ends with the release, a cancel, or the scroller leaving the page.
      const handleLostCapture = (lost: PointerEvent) => {
        if (lost.pointerId !== down.pointerId) return;
        element.removeEventListener("pointermove", handlePointerMove);
        element.removeEventListener("lostpointercapture", handleLostCapture);
      };
      element.addEventListener("pointermove", handlePointerMove);
      element.addEventListener("lostpointercapture", handleLostCapture);
    };
    element.addEventListener("pointerdown", handlePointerDown);
    return () => element.removeEventListener("pointerdown", handlePointerDown);
  }, [scroller, svg, controls]);
}
