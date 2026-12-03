// The chart's delegated pointer listeners, one per event on the SVG: a click selects a chart
// node's block, and hovering a chart node with a diagnostic shows its message. A touch hovers
// nothing, so a tap on a flagged chart node shows its message in the block's editor alone.
import { useCallback, useEffect, useState, useRef, type RefObject } from "react";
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

/** The block of the chart node that holds `target`, read from its `data-block`. */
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
 * The flagged owner whose diagnostic message shows: the one whose chart node is under a mouse or
 * a pen, until it has left both that chart node and the message for 250 ms. The message's own
 * pointer events call `hover` with its owner, or with null when the pointer leaves.
 */
export function useHoverMessage(
  svg: RefObject<SVGSVGElement | null>,
  owners: ReadonlySet<NodeId> | undefined,
) {
  const [owner, setOwner] = useState<NodeId | null>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover = useCallback((hoveredOwner: NodeId | null) => {
    if (leave.current !== null) clearTimeout(leave.current);
    leave.current = null;
    if (hoveredOwner !== null) setOwner(hoveredOwner);
    else leave.current = setTimeout(() => setOwner(null), 250);
  }, []);
  useEffect(() => {
    const element = svg.current;
    if (!element || !owners) return;
    const handlePointerOver = (event: PointerEvent) => {
      if (!isHovering(event)) return;
      const found = findBlock(findTargetElement(event));
      hover(found && owners.has(found) ? found : null);
    };
    const handlePointerLeave = (event: PointerEvent) => {
      if (isHovering(event)) hover(null);
    };
    element.addEventListener("pointerover", handlePointerOver);
    element.addEventListener("pointerleave", handlePointerLeave);
    return () => {
      element.removeEventListener("pointerover", handlePointerOver);
      element.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, [svg, owners, hover]);
  const messageOwner = owners && owner !== null && owners.has(owner) ? owner : null;
  return { messageOwner, hover };
}
