// What the chart draws while running (`run.md`, Path and marks), from the driver's published state:
// the path, the ✓ / ✗ marks of the diamonds and of their comparisons, the current chart node, and
// the breakpoint. Each is keyed on a chart node, so nothing maps an event back to one.
import type { ChartNodeId, NodeId } from "@/lang/types";
import type { ChartEdge, ChartLayout, PlacedNode } from "./layout";

/** The published state that the path is drawn from, for the routine whose chart is drawn. */
export type PathState = {
  /** The run's step. */
  step: number;
  /** The run finished (`done`): `End` is on the path. */
  finished: boolean;
  activeNode: ChartNodeId | null;
  /** Each chart node visited in the current pass, with the order of its last visit. */
  taken: Readonly<Record<ChartNodeId, number>>;
  marks: Readonly<Record<ChartNodeId, boolean>>;
  comparisons: Readonly<Record<ChartNodeId, Record<NodeId, boolean>>>;
  breakpoint: ChartNodeId | null;
};

export type Path = {
  /** Chart node ids drawn in the taken-path color. */
  takenNodes: Set<ChartNodeId>;
  /** Edge ids drawn in the taken-path color. */
  takenEdges: Set<string>;
  /** Diamond chart node id → ✓ (true) or ✗ (false). */
  marks: Map<ChartNodeId, boolean>;
  /** Diamond chart node id → the ✓ or ✗ of each comparison of its condition, by its node id. */
  comparisons: Map<ChartNodeId, Record<NodeId, boolean>>;
  /** The chart node the run is at, outlined as running or as where the run failed. */
  current: ChartNodeId | null;
  /**
   * The run's step, at each of which the canvas scrolls the current chart node into sight
   * (`chart.md`, Zoom and highlight).
   */
  step: number;
  breakpoint: ChartNodeId | null;
};

/**
 * When the run was at `node` in its current pass, as an order: `Start` and the Input chart nodes
 * before every visit, `End` after every visit once the run has finished, and any other chart node
 * at its last visit; undefined for a chart node off the path.
 */
function findOrder(node: PlacedNode, state: PathState): number | undefined {
  if (node.part === "start" || node.part === "input") return node.id - Number.MAX_SAFE_INTEGER;
  if (node.part === "end") return state.finished ? Number.POSITIVE_INFINITY : undefined;
  return state.taken[node.id];
}

/**
 * The path, the marks, the current chart node, and the breakpoint of `chart` (`run.md`, Path and
 * marks). An edge out of a chart node, and the junctions after it up to the next chart node the
 * run visits, are on the path once the run went on from that chart node to the next: a diamond or
 * a check as soon as its mark labels the edge, any other chart node once the next one is visited
 * after it.
 */
export function toPath(chart: ChartLayout, state: PathState): Path {
  const byId = new Map(chart.nodes.map((node) => [node.id, node]));
  const out = new Map<ChartNodeId, ChartEdge[]>();
  for (const edge of chart.edges) out.set(edge.from, [...(out.get(edge.from) ?? []), edge]);
  const takenNodes = new Set<ChartNodeId>();
  const takenEdges = new Set<string>();
  for (const node of chart.nodes) {
    const order = findOrder(node, state);
    if (order === undefined) continue;
    takenNodes.add(node.id);
    const mark = state.marks[node.id];
    // A diamond or a check without a mark hasn't answered, so no edge out of it is on the path.
    if (node.shape === "diamond" && mark === undefined) continue;
    const label = node.shape === "diamond" ? (mark ? "yes" : "no") : undefined;
    let edge = out.get(node.id)?.find((each) => each.label === label);
    // The edges up to the next chart node that the run visits, through the junctions on the way.
    const chain: ChartEdge[] = [];
    let next: PlacedNode | undefined;
    while (edge) {
      chain.push(edge);
      next = byId.get(edge.to);
      edge = next?.shape === "junction" ? out.get(next.id)?.[0] : undefined;
    }
    const nextOrder = next && findOrder(next, state);
    if (node.shape !== "diamond" && (nextOrder === undefined || nextOrder <= order)) continue;
    for (const each of chain) {
      takenEdges.add(each.id);
      if (byId.get(each.to)?.shape === "junction") takenNodes.add(each.to);
    }
  }
  const diamonds = (each: ChartNodeId) => byId.get(each)?.shape === "diamond";
  const marks = new Map(
    Object.entries(state.marks)
      .map(([id, mark]): [ChartNodeId, boolean] => [Number(id), mark])
      .filter(([id]) => diamonds(id)),
  );
  const comparisons = new Map(
    Object.entries(state.comparisons)
      .map(([id, results]): [ChartNodeId, Record<NodeId, boolean>] => [Number(id), results])
      .filter(([id]) => diamonds(id)),
  );
  return {
    takenNodes,
    takenEdges,
    marks,
    comparisons,
    current: state.activeNode,
    step: state.step,
    breakpoint: state.breakpoint,
  };
}
