// The path, marks, current chart node, and breakpoint drawn while running (`run.md`, Path and marks).
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import type { ChartNode, ChartNodeId, NodeId } from "@/lang/types";
import { estimatedWidth, type ChartLayout } from "./layout";
import { toPath, type PathState } from "./path";
import { getChartNode, getLayout } from "./testing";

const { bin, brk, each, range, if_, num, print, str, v, program } = ast;

const yes = print(str("zero"));
const branch = if_(bin("==", v("i"), num(0)), [yes], [print(v("i"))]);
const loop = each("i", range(num(3)), [branch]);
const after = print(str("done"));
const chart = getLayout(program([loop, after]), {
  routine: "main",
  inputs: {},
  measure: estimatedWidth,
});

const findNodeId = (block: NodeId | null, part: ChartNode["part"], drawn = chart) =>
  getChartNode(drawn, block, part).id;

function state(partial: Partial<PathState>): PathState {
  return {
    step: 0,
    finished: false,
    activeNode: null,
    taken: {},
    marks: {},
    comparisons: {},
    breakpoint: null,
    ...partial,
  };
}

/** The visits of `nodes` in order, as the driver records them in `taken`. */
const visited = (...nodes: ChartNodeId[]) =>
  Object.fromEntries(nodes.map((node, i) => [node, i + 1]));

/** The ids of the edges from `from`, each with its label. */
const edgesFrom = (from: ChartNodeId, drawn: ChartLayout = chart) =>
  drawn.edges.filter((edge) => edge.from === from);

describe("toPath (run.md, Path and marks)", () => {
  const check = findNodeId(loop.id, "check");
  const take = findNodeId(loop.id, "take");
  const cond = findNodeId(branch.id, "cond");
  const box = findNodeId(yes.id, "stmt");

  it("draws the chart nodes visited in the pass and the edges between them, a labeled one by its mark", () => {
    const path = toPath(
      chart,
      state({ taken: visited(check, take, cond, box), marks: { [check]: true, [cond]: true } }),
    );
    expect(path.takenNodes.has(findNodeId(null, "start"))).toBe(true);
    expect(path.takenNodes.has(findNodeId(loop.id, "top"))).toBe(true);
    expect(path.takenNodes.has(findNodeId(null, "end"))).toBe(false);
    const taken = edgesFrom(cond).filter((edge) => path.takenEdges.has(edge.id));
    expect(taken.map((edge) => edge.label)).toEqual(["yes"]);
    expect(path.marks).toEqual(
      new Map([
        [check, true],
        [cond, true],
      ]),
    );
  });

  it("puts a diamond's edge on the path once its mark labels it, before the next visit", () => {
    const path = toPath(chart, state({ taken: visited(check), marks: { [check]: true } }));
    const into = edgesFrom(check).find((edge) => path.takenEdges.has(edge.id));
    expect(into?.to).toBe(take);
    expect(path.takenNodes.has(take)).toBe(false);
  });

  it("leaves a box's edge off the path until the run visits the chart node after it", () => {
    // The box is the last of the body; its back edge leads to the check, visited before it.
    const inPass = toPath(
      chart,
      state({ taken: visited(check, take, cond, box), marks: { [check]: true, [cond]: true } }),
    );
    const back = edgesFrom(findNodeId(branch.id, "merge"))[0];
    expect(back && inPass.takenEdges.has(back.id)).toBe(false);
    const ended = toPath(
      chart,
      state({ taken: visited(take, cond, box, check), marks: { [check]: false, [cond]: true } }),
    );
    expect(back && ended.takenEdges.has(back.id)).toBe(true);
  });

  it("draws a loop's No edge through its exit once the check that ends the loop answered", () => {
    const path = toPath(
      chart,
      state({ taken: visited(take, cond, box, check), marks: { [check]: false } }),
    );
    const exit = findNodeId(loop.id, "exit");
    const no = edgesFrom(check).find((edge) => edge.label === "no");
    expect(no && path.takenEdges.has(no.id)).toBe(true);
    expect(path.takenNodes.has(exit)).toBe(true);
    const onward = edgesFrom(exit)[0];
    expect(onward && path.takenEdges.has(onward.id)).toBe(true);
  });

  it("draws a break's edge through the exit, and not the check's No edge", () => {
    const stop = brk();
    const jumpy = each("i", range(num(3)), [if_(bin("==", v("i"), num(1)), [stop])]);
    const next = print(str("done"));
    const drawn = getLayout(program([jumpy, next]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const jumpyCheck = findNodeId(jumpy.id, "check", drawn);
    const jumpBox = findNodeId(stop.id, "stmt", drawn);
    const path = toPath(
      drawn,
      state({
        taken: visited(jumpyCheck, jumpBox, findNodeId(next.id, "stmt", drawn)),
        marks: { [jumpyCheck]: true },
      }),
    );
    const no = edgesFrom(jumpyCheck, drawn).find((edge) => edge.label === "no");
    const jump = edgesFrom(jumpBox, drawn)[0];
    expect(no && path.takenEdges.has(no.id)).toBe(false);
    expect(jump && path.takenEdges.has(jump.id)).toBe(true);
  });

  it("gives a diamond's chart node the marks of its condition's comparisons", () => {
    const results = { comparison: true };
    const path = toPath(chart, state({ comparisons: { [cond]: results } }));
    expect(path.comparisons).toEqual(new Map([[cond, results]]));
  });

  it("passes the current chart node and the breakpoint on, and puts End on the path once finished", () => {
    const path = toPath(chart, state({ activeNode: take, breakpoint: check, finished: true }));
    expect(path.current).toBe(take);
    expect(path.breakpoint).toBe(check);
    expect(path.takenNodes.has(findNodeId(null, "end"))).toBe(true);
  });
});
