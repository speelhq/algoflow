// The chart's delegated pointer listener on the SVG: a click selects a chart node's block.
import { useEffect, type RefObject } from "react";
import type { ChartNodeId, NodeId } from "@/lang/types";

/**
 * A click on a chart node that has a block, a loop's check and take included: its block, the
 * chart node, and the slot clicked.
 */
export type OnSelect = (block: NodeId, node: ChartNodeId, slot?: string) => void;

/** The element an event happened on; undefined for a target that isn't an element. */
const findTargetElement = (event: MouseEvent): Element | undefined =>
  event.target instanceof Element ? event.target : undefined;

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
