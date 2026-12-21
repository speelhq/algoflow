// How the canvas scrolls: it makes room for the editor on the edited chart node's right and
// shows it, it scrolls the selected block's chart node and a run's current one into sight, and a
// drag on its empty part scrolls it. A mouse drag on the canvas and a touch drag close no popup.
import { useEffect, useEffectEvent, useLayoutEffect, type RefObject } from "react";
import { DRAG_DISTANCE_PX } from "./drag";

/** A stretch of one axis of the canvas's content, in px. */
export type Span = { start: number; end: number };

/**
 * What the canvas shows of a chart node, in its content: the chart node with the gap the canvas
 * keeps beside it and the open editor, sideways, and the chart node alone, downward.
 */
export type Sight = { x: Span; y: Span };

/**
 * Where the canvas scrolls along one axis to show `span` in a view `size` px long at `scroll`: by
 * the least distance where the span fits, and to the span's start where it doesn't. It is the
 * editor's rule (`toEditorScroll`), which shows the span's end, with a scroll back to the span's
 * start where the span lies before the view.
 */
export function toNearestScroll(scroll: number, size: number, span: Span): number {
  return Math.min(span.start, toEditorScroll(scroll, size, span));
}

/**
 * `span` with `room` on each side, or with as much as a view `size` px long holds, the same on
 * either side.
 */
export function toSpanWithRoom(span: Span, room: number, size: number): Span {
  const kept = Math.min(room, Math.max(0, (size - (span.end - span.start)) / 2));
  return { start: span.start - kept, end: span.end + kept };
}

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
  edited: Span | null;
};

/**
 * Where the canvas scrolls to show the open editor (`editor.md`, Block editor). Where the chart node
 * and the editor fit side by side, the canvas scrolls by the width that is missing on the right;
 * otherwise it scrolls the chart node's left edge to the gap at the canvas's left edge, and the
 * editor covers the chart node's right part.
 */
export function toEditorScroll(scrollLeft: number, canvasWidth: number, edited: Span): number {
  const { start, end } = edited;
  return end - start <= canvasWidth ? Math.max(scrollLeft, end - canvasWidth) : start;
}

/**
 * Adds room for the open editor where the content lacks it, and scrolls the canvas to show it
 * (`toEditorScroll`) whenever the edited chart node or the editor moves. Returns the width added
 * to the content.
 */
export function useEditorRoom(scroller: RefObject<HTMLDivElement | null>, widths: Widths): number {
  const { canvasWidth, contentWidth, edited } = widths;
  const start = edited?.start ?? null;
  const end = edited?.end ?? null;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || start === null || end === null) return;
    const target = toEditorScroll(element.scrollLeft, canvasWidth, { start, end });
    if (target !== element.scrollLeft) element.scrollTo({ left: target, behavior: "instant" });
  }, [scroller, start, end, canvasWidth]);
  // The content's x that the canvas shows at its right edge while the editor is open.
  const reach = start === null || end === null ? null : Math.min(end, start + canvasWidth);
  return reach === null ? 0 : Math.max(0, reach - contentWidth);
}

/**
 * Scrolls the canvas to show `sight` at each new `at`, null while there is nothing to show
 * (`chart.md`, Zoom and highlight): by the least distance, with `room` px above and below the chart
 * node where the canvas holds it. The `inset` px at the canvas's top, the margin kept for the run
 * bar, are out of sight. A zoom or an edit that moves the chart node scrolls nothing here, so the
 * canvas stays where the zoom put it.
 */
export function useScrollIntoSight(
  scroller: RefObject<HTMLDivElement | null>,
  at: number | null,
  view: { sight: Sight | null; inset: number; room: number },
) {
  const scroll = useEffectEvent(() => {
    const element = scroller.current;
    const { sight, inset, room } = view;
    if (!element || !sight) return;
    const height = element.clientHeight - inset;
    const left = toNearestScroll(element.scrollLeft, element.clientWidth, sight.x);
    const y = toSpanWithRoom(sight.y, room, height);
    const top = toNearestScroll(element.scrollTop + inset, height, y) - inset;
    if (left !== element.scrollLeft || top !== element.scrollTop) {
      element.scrollTo({ left, top, behavior: "instant" });
    }
  });
  useLayoutEffect(() => {
    if (at !== null) scroll();
  }, [at]);
}

/**
 * Keeps the click that follows the release being handled from every listener of the page, because
 * a listener on the window's capture runs before all others. The browser fires that click in the
 * same task as the release, so the listener is gone before any later click.
 */
function stopNextClick() {
  const handleClick = (click: MouseEvent) => click.stopPropagation();
  window.addEventListener("click", handleClick, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", handleClick, { capture: true }), 0);
}

/**
 * Whether a popup closes for a touch drag, which leaves the block editor and the block menu open
 * (`editor.md`, Block editor; Block menu). Base UI closes a popup on an outside touch that moves
 * with the touch's own event, and on a tap with the tap's `mousedown`, which the browser also sends
 * for a touch that moves too little to scroll.
 */
export function isTouchDrag(details: { reason: string; event: Event }): boolean {
  return details.reason === "outside-press" && details.event.type.startsWith("touch");
}

/**
 * A mouse drag that starts on the empty canvas scrolls it with the pointer (`chart.md`, Zoom and
 * highlight), once the pointer has moved as far as it moves to drag a block (`DRAG_DISTANCE_PX`).
 * The click that the browser fires on the release of a drag reaches no listener, so the drag is no
 * press outside an open popup, such as the block editor (`editor.md`, Block editor); a press that
 * moves less stays a click. The empty canvas is every part of the scroller's content outside the
 * chart nodes of `svg` and the `controls` layer of connectors, menus, and messages. A press on a
 * scroll bar targets the scroller itself, so it never starts a drag, whether the scroll bar takes
 * room or overlays the content. A touch or pen drag scrolls the canvas as the browser scrolls any
 * page, so handling it here too would scroll the canvas twice.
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
      let dragging = false;
      const handlePointerMove = (move: PointerEvent) => {
        if (move.pointerId !== down.pointerId) return;
        const moved = { x: move.clientX - start.x, y: move.clientY - start.y };
        dragging ||= Math.hypot(moved.x, moved.y) > DRAG_DISTANCE_PX;
        if (!dragging) return;
        element.scrollTo({
          left: scrolled.left - moved.x,
          top: scrolled.top - moved.y,
          behavior: "instant",
        });
      };
      const handlePointerUp = (up: PointerEvent) => {
        if (up.pointerId === down.pointerId && dragging) stopNextClick();
      };
      // The capture ends with the release, a cancel, or the scroller leaving the page.
      const handleLostCapture = (lost: PointerEvent) => {
        if (lost.pointerId !== down.pointerId) return;
        element.removeEventListener("pointermove", handlePointerMove);
        element.removeEventListener("pointerup", handlePointerUp);
        element.removeEventListener("lostpointercapture", handleLostCapture);
      };
      element.addEventListener("pointermove", handlePointerMove);
      element.addEventListener("pointerup", handlePointerUp);
      element.addEventListener("lostpointercapture", handleLostCapture);
    };
    element.addEventListener("pointerdown", handlePointerDown);
    return () => element.removeEventListener("pointerdown", handlePointerDown);
  }, [scroller, svg, controls]);
}
