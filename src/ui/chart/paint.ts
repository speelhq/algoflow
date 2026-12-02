// What the chart draws while running, derived from the driver state
// and the layout: the taken path, the ✓ / ✗ marks of the diamonds and of their comparisons, the
// current chart node, and the breakpoint.
// Chart nodes are matched to statements through `owner` and `role`, never through a type.
import type { NodeId } from "@/lang/types";
import type { StepEvent } from "@/store/steps";
import type { ChartLayout, ChartNode } from "./layout";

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
  takenNodes: Set<string>;
  /** Edge ids drawn in the taken-path color. */
  takenEdges: Set<string>;
  /** Diamond chart node id → ✓ (true) or ✗ (false). */
  marks: Map<string, boolean>;
  /** Diamond chart node id → the ✓ or ✗ of each comparison of its condition, by its node id. */
  comparisons: Map<string, Record<NodeId, boolean>>;
  /** The chart node the run is at, outlined as running or as where the run failed. */
  current: string | null;
  breakpoint: string | null;
};

/**
 * The chart node that stands for an owner: a loop over values' check, else a statement's own
 * chart node, or a function's `Start`.
 */
export function nodeFor(nodes: readonly ChartNode[], owner: NodeId): ChartNode | undefined {
  const own = nodes.filter((node) => node.owner === owner);
  return (
    own.find((node) => node.role === "check") ??
    own.find((node) => node.role === "stmt" || node.role === "start")
  );
}

/** The current chart node: a loop over values' take on its `loop`, its check on its other events. */
export function currentNode(chart: ChartLayout, view: RunView): string | null {
  if (view.activeId === null) return null;
  const owner = view.activeId;
  const take = chart.nodes.find((node) => node.owner === owner && node.role === "take");
  const passing = view.lastEvent?.type === "loop" && view.lastEvent.nodeId === owner;
  if (take && passing) return take.id;
  return nodeFor(chart.nodes, owner)?.id ?? null;
}

function isTaken(node: ChartNode, view: RunView): boolean {
  if (node.role === "start" || node.role === "input") return true;
  if (node.role === "end") return view.finished;
  // A loop's take is on the path once a pass has started, so a loop with no pass leaves it off.
  if (node.role === "take") return node.owner !== null && node.owner in view.passed;
  return node.owner !== null && node.owner in view.taken;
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
    const mark = from.owner === null ? undefined : view.marks[from.owner];
    // A labeled edge follows its diamond's mark; once a loop's mark is cleared on leaving
    // it (control is elsewhere), its `No` edge is taken when what it leads to is: what follows
    // the loop, or its exit, unless a jump on the path is what reached the exit.
    const left = mark === undefined && from.owner !== null && from.owner !== view.activeId;
    const isReachedByJump = (exit: ChartNode) =>
      chart.edges.some(
        (other) => other.to === exit.id && !other.label && takenNodes.has(other.from),
      );
    const past = to.owner !== from.owner || (to.role === "exit" && !isReachedByJump(to));
    const follows =
      !edge.label || mark === (edge.label === "yes") || (left && edge.label === "no" && past);
    if (follows) takenEdges.add(edge.id);
  }
  const marks = new Map<string, boolean>();
  for (const [owner, mark] of Object.entries(view.marks)) {
    const node = nodeFor(chart.nodes, owner);
    if (node?.shape === "diamond") marks.set(node.id, mark);
  }
  const comparisons = new Map<string, Record<NodeId, boolean>>();
  for (const [owner, results] of Object.entries(view.comparisons)) {
    const node = nodeFor(chart.nodes, owner);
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
