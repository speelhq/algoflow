// The chart's delegated pointer listeners, one per event on the SVG: a click selects a chart
// node's block, and hovering a chart node names its block.
import { useEffect, type RefObject } from "react";
import type { ChartNodeId, NodeId } from "@/lang/types";
import { isHovering } from "@/ui/app/touch";

/**
 * A click on a chart node that has a block, a loop's check and take included: its block, the
 * chart node, and the slot clicked.
 */
export type OnSelect = (block: NodeId, node: ChartNodeId, slot?: string) => void;

/** The element an event happened on; undefined for a target that isn't an element. */
const findTargetElement = (event: MouseEvent): Element | undefined =>
  event.target instanceof Element ? event.target : undefined;

/** The block of the chart node that contains `target`, read from its `data-block`. */
const findBlock = (target: Element | undefined): NodeId | undefined =>
  target?.closest<SVGGElement>("[data-block]")?.dataset.block;

/** A click on any part of a chart node selects its block, with the chart node and the slot clicked. */
export function useClickToSelect(
  svg: RefObject<SVGSVGElement | null>,
  onSelect: OnSelect | undefined,
) {
  useEffect(() => {
    const element = svg.current;
    if (!element || !onSelect) return;
    const handleClick = (event: MouseEvent) => {
      const target = findTargetElement(event);
      const chartNode = target?.closest<SVGGElement>("[data-block]");
      const block = chartNode?.dataset.block;
      const span = target?.closest<SVGElement>("[data-block-slot]");
      if (block) onSelect(block, Number(chartNode.dataset.chartNode), span?.dataset.blockSlot);
    };
    element.addEventListener("click", handleClick);
    return () => element.removeEventListener("click", handleClick);
  }, [svg, onSelect]);
}

/**
 * Calls `onHover` with the block of the chart node that a mouse or a pen comes over, and with null
 * when it comes over no chart node or leaves the chart, so the Python tab lights the block's lines
 * (`pages.md`, Panel, Python tab).
 */
export function useHoverBlock(
  svg: RefObject<SVGSVGElement | null>,
  onHover: ((block: NodeId | null) => void) | undefined,
) {
  useEffect(() => {
    const element = svg.current;
    if (!element || !onHover) return;
    const handlePointerOver = (event: PointerEvent) => {
      if (isHovering(event)) onHover(findBlock(findTargetElement(event)) ?? null);
    };
    const handlePointerLeave = (event: PointerEvent) => {
      if (isHovering(event)) onHover(null);
    };
    element.addEventListener("pointerover", handlePointerOver);
    element.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      element.removeEventListener("pointerover", handlePointerOver);
      element.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, [svg, onHover]);
}
