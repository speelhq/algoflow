// What the chart tests share: a chart laid out for a routine the test knows the program holds.
import { toFlowGraph } from "@/lang/flow";
import type { ChartNode, NodeId, Program, Routine } from "@/lang/types";
import { layout, type ChartLayout, type LayoutOptions, type PlacedNode } from "./layout";

/** The chart of `opts.routine`, laid out from its flow graph; throws when the routine names no function. */
export function getLayout(
  program: Program,
  opts: LayoutOptions & { routine: Routine },
): ChartLayout {
  return layout(program, toFlowGraph(program, opts.routine), opts);
}

/** The chart node of `block` that is its `part`; throws when the chart has none. */
export function getChartNode(
  chart: ChartLayout,
  block: NodeId | null,
  part: ChartNode["part"],
): PlacedNode {
  const found = chart.nodes.find((node) => node.block === block && node.part === part);
  if (!found) throw new Error(`no ${part} of ${String(block)}`);
  return found;
}
