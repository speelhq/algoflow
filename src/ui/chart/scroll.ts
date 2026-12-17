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
  /**
   * Where the edited chart node's left edge and the open editor's right edge stand in the content,
   * each with the gap the canvas keeps beside it; null while no editor is open.
   */
  edited: { left: number; right: number } | null;
};

type Edited = NonNullable<Widths["edited"]>;

/**
 * Where the canvas scrolls to show the open editor (`editor.md`, Block editor). Where the chart node
 * and the editor fit side by side, the canvas scrolls by the width that is missing on the right;
 * otherwise it scrolls the chart node's left edge to the gap at the canvas's left edge, and the
 * editor covers the chart node's right part.
 */
export function toEditorScroll(scrollLeft: number, canvasWidth: number, edited: Edited): number {
  const { left, right } = edited;
  return right - left <= canvasWidth ? Math.max(scrollLeft, right - canvasWidth) : left;
}

/**
 * Adds room for the open editor where the content lacks it, and scrolls the canvas to show it
 * (`toEditorScroll`). Returns the width added to the content.
 */
export function useEditorRoom(scroller: RefObject<HTMLDivElement | null>, widths: Widths): number {
  const { canvasWidth, contentWidth, edited } = widths;
  const left = edited?.left ?? null;
  const right = edited?.right ?? null;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || left === null || right === null) return;
    const target = toEditorScroll(element.scrollLeft, canvasWidth, { left, right });
    if (target !== element.scrollLeft) element.scrollTo({ left: target, behavior: "instant" });
  }, [scroller, left, right, canvasWidth]);
  // The content's x that the canvas shows at its right edge while the editor is open.
  const reach = left === null || right === null ? null : Math.min(right, left + canvasWidth);
  return reach === null ? 0 : Math.max(0, reach - contentWidth);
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
