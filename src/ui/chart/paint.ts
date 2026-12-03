// What the chart draws while running, derived from the driver state
// and the layout: the taken path, the ✓ / ✗ marks of the diamonds and of their comparisons, the
// current chart node, and the breakpoint.
// Chart nodes are matched to statements through `block` and `part`, never through a type.
import type { ChartNodeId, NodeId } from "@/lang/types";
import type { StepEvent } from "@/store/steps";
import type { ChartLayout, PlacedNode } from "./layout";

export type RunView = {
  /** The run finished (`done`): `End` is on the taken path. */
  finished: boolean;
  activeId: NodeId | null;
  lastEvent: StepEvent | null;
  taken: Record<NodeId, true>;
  /** The loops with a pass since they were last entered: their takes are on the taken path. */
  passed: Record<NodeId, true>;
  marks: Record<NodeId, boolean>;
  comparisons: Record<NodeId, Record<NodeId, boolean>>;
  breakpoint: NodeId | null;
};

export type Paint = {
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
  breakpoint: ChartNodeId | null;
};

/**
 * The chart node that stands for a block: a loop over values' check, else a statement's box or
 * diamond, or a function's `Start`.
 */
export function nodeFor(nodes: readonly PlacedNode[], block: NodeId): PlacedNode | undefined {
  const own = nodes.filter((node) => node.block === block);
  return (
    own.find((node) => node.part === "check") ??
    own.find((node) => node.part === "stmt" || node.part === "cond" || node.part === "start")
  );
}

/** The current chart node: a loop over values' take on its `loop`, its check on its other events. */
export function currentNode(chart: ChartLayout, view: RunView): ChartNodeId | null {
  if (view.activeId === null) return null;
  const block = view.activeId;
  const take = chart.nodes.find((node) => node.block === block && node.part === "take");
  const passing = view.lastEvent?.type === "loop" && view.lastEvent.nodeId === block;
  if (take && passing) return take.id;
  return nodeFor(chart.nodes, block)?.id ?? null;
}

function isTaken(node: PlacedNode, view: RunView): boolean {
  if (node.part === "start" || node.part === "input") return true;
  if (node.part === "end") return view.finished;
  // A loop's take is on the path once a pass has started, so a loop with no pass leaves it off.
  if (node.part === "take") return node.block !== null && node.block in view.passed;
  return node.block !== null && node.block in view.taken;
}

export function paint(chart: ChartLayout, view: RunView): Paint {
  const byId = new Map(chart.nodes.map((node) => [node.id, node]));
  const takenNodes = new Set(
    chart.nodes.filter((node) => isTaken(node, view)).map((node) => node.id),
  );
  const takenEdges = new Set<string>();
  for (const edge of chart.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to || !takenNodes.has(from.id) || !takenNodes.has(to.id)) continue;
    const mark = from.block === null ? undefined : view.marks[from.block];
    // A labeled edge follows its diamond's mark; once a loop's mark is cleared on leaving
    // it (control is elsewhere), its `No` edge is taken when what it leads to is: what follows
    // the loop, or its exit, unless a jump on the path is what reached the exit.
    const left = mark === undefined && from.block !== null && from.block !== view.activeId;
    const isReachedByJump = (exit: PlacedNode) =>
      chart.edges.some(
        (other) => other.to === exit.id && !other.label && takenNodes.has(other.from),
      );
    const past = to.block !== from.block || (to.part === "exit" && !isReachedByJump(to));
    const follows =
      !edge.label || mark === (edge.label === "yes") || (left && edge.label === "no" && past);
    if (follows) takenEdges.add(edge.id);
  }
  // A loop's exit is on the path once its `No` edge or a jump reaches it, so the edge on from the
  // exit waits until the loop has ended.
  for (const node of chart.nodes) {
    if (node.part !== "exit" || !takenNodes.has(node.id)) continue;
    if (chart.edges.some((edge) => edge.to === node.id && takenEdges.has(edge.id))) continue;
    takenNodes.delete(node.id);
    for (const edge of chart.edges) if (edge.from === node.id) takenEdges.delete(edge.id);
  }
  const marks = new Map<ChartNodeId, boolean>();
  for (const [block, mark] of Object.entries(view.marks)) {
    const node = nodeFor(chart.nodes, block);
    if (node?.shape === "diamond") marks.set(node.id, mark);
  }
  const comparisons = new Map<ChartNodeId, Record<NodeId, boolean>>();
  for (const [block, results] of Object.entries(view.comparisons)) {
    const node = nodeFor(chart.nodes, block);
    if (node?.shape === "diamond") comparisons.set(node.id, results);
  }
  const point = view.breakpoint === null ? undefined : nodeFor(chart.nodes, view.breakpoint);
  return {
    takenNodes,
    takenEdges,
    marks,
    comparisons,
    current: currentNode(chart, view),
    breakpoint: point?.id ?? null,
  };
}
