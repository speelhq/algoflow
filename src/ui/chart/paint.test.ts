// The taken path, marks, current chart node, and breakpoint drawn while running.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import type { ChartNode } from "@/lang/types";
import { estimatedWidth } from "./layout";
import { currentNode, paint, type RunView } from "./paint";
import { getChartNode, getLayout } from "./testing";

const { bin, each, range, if_, num, print, str, v, program } = ast;

const yes = print(str("zero"));
const branch = if_(bin("==", v("i"), num(0)), [yes], [print(v("i"))]);
const loop = each("i", range(num(3)), [branch]);
const after = print(str("done"));
const chart = getLayout(program([loop, after]), {
  routine: "main",
  inputs: {},
  measure: estimatedWidth,
});

const findNodeId = (block: string | null, part: ChartNode["part"]) =>
  getChartNode(chart, block, part).id;

function view(partial: Partial<RunView>): RunView {
  return {
    finished: false,
    activeId: null,
    lastEvent: null,
    taken: {},
    passed: {},
    marks: {},
    comparisons: {},
    breakpoint: null,
    ...partial,
  };
}

describe("currentNode", () => {
  it("is a loop over values' check on its enter and its take on a pass", () => {
    const enter = view({ activeId: loop.id, lastEvent: { type: "enter", nodeId: loop.id } });
    expect(currentNode(chart, enter)).toBe(findNodeId(loop.id, "check"));
    const pass = view({ activeId: loop.id, lastEvent: { type: "loop", nodeId: loop.id } });
    expect(currentNode(chart, pass)).toBe(findNodeId(loop.id, "take"));
  });

  it("is the statement's own chart node otherwise, and none before the first step", () => {
    expect(currentNode(chart, view({ activeId: branch.id }))).toBe(findNodeId(branch.id, "cond"));
    expect(currentNode(chart, view({}))).toBeNull();
  });
});

describe("paint", () => {
  it("draws the path of the current pass, a labeled edge by its diamond's mark", () => {
    const p = paint(
      chart,
      view({
        taken: { [loop.id]: true, [branch.id]: true, [yes.id]: true },
        marks: { [loop.id]: true, [branch.id]: true },
      }),
    );
    const diamond = findNodeId(branch.id, "cond");
    expect(p.takenNodes.has(findNodeId(null, "start"))).toBe(true);
    expect(p.takenNodes.has(diamond)).toBe(true);
    expect(p.takenNodes.has(findNodeId(null, "end"))).toBe(false);
    const labeled = chart.edges.filter((edge) => edge.from === diamond);
    const taken = labeled.filter((edge) => p.takenEdges.has(edge.id)).map((edge) => edge.label);
    expect(taken).toEqual(["yes"]);
    expect(p.marks.get(diamond)).toBe(true);
    expect(p.marks.get(findNodeId(loop.id, "check"))).toBe(true);
  });

  it("puts a loop's take on the path only once a pass has started", () => {
    const take = findNodeId(loop.id, "take");
    const entered = { [loop.id]: true } as const;
    expect(paint(chart, view({ taken: entered })).takenNodes.has(take)).toBe(false);
    const passing = view({ taken: entered, passed: entered, marks: { [loop.id]: true } });
    expect(paint(chart, passing).takenNodes.has(take)).toBe(true);
  });

  it("gives a diamond's chart node the marks of its condition's comparisons", () => {
    const results = { comparison: true };
    const p = paint(chart, view({ comparisons: { [branch.id]: results } }));
    expect(p.comparisons).toEqual(new Map([[findNodeId(branch.id, "cond"), results]]));
  });

  it("takes a loop's No edge to the next statement once the loop's mark is cleared", () => {
    const p = paint(
      chart,
      view({ activeId: after.id, taken: { [loop.id]: true, [after.id]: true } }),
    );
    const no = chart.edges.find(
      (edge) => edge.from === findNodeId(loop.id, "check") && edge.label === "no",
    );
    expect(no && p.takenEdges.has(no.id)).toBe(true);
  });

  it("takes a loop's No edge into a following loop's first chart node once control is there", () => {
    const first = each("i", range(num(2)), [print(v("i"))]);
    const second = each("j", range(num(2)), [print(v("j"))]);
    const twice = getLayout(program([first, second]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const check = getChartNode(twice, first.id, "check");
    const no = twice.edges.find((edge) => edge.from === check.id && edge.label === "no");
    const paintActive = (activeId: string) =>
      paint(twice, view({ activeId, taken: { [first.id]: true, [second.id]: true } }));
    expect(no && paintActive(second.id).takenEdges.has(no.id)).toBe(true);
    // Before its first check the loop is current and has no mark: its No edge is not taken.
    expect(no && paintActive(first.id).takenEdges.has(no.id)).toBe(false);
  });

  it("after a loop with a break, the No edge is taken unless the break reached the exit", () => {
    const stop = ast.brk();
    const jumpy = each("i", range(num(3)), [if_(bin("==", v("i"), num(1)), [stop])]);
    const next = print(str("done"));
    const drawn = getLayout(program([jumpy, next]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const check = getChartNode(drawn, jumpy.id, "check");
    const no = drawn.edges.find((edge) => edge.from === check.id && edge.label === "no");
    const jump = drawn.edges.find((edge) => edge.from === getChartNode(drawn, stop.id, "stmt").id);
    const paintTaken = (taken: Record<string, true>) =>
      paint(drawn, view({ activeId: next.id, taken }));
    const ended = paintTaken({ [jumpy.id]: true, [next.id]: true });
    expect(no && ended.takenEdges.has(no.id)).toBe(true);
    const broke = paintTaken({ [jumpy.id]: true, [stop.id]: true, [next.id]: true });
    expect(no && broke.takenEdges.has(no.id)).toBe(false);
    expect(jump && broke.takenEdges.has(jump.id)).toBe(true);
  });

  it("takes the edge on from a loop's exit only once the loop has ended", () => {
    const shown = print(v("j"));
    const inner = each("j", range(num(2)), [shown]);
    const outer = each("i", range(num(2)), [inner]);
    const nested = getLayout(program([outer]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const exit = getChartNode(nested, inner.id, "exit");
    const onward = nested.edges.find((edge) => edge.from === exit.id);
    if (!onward) throw new Error("no edge from the inner exit");
    const taken = { [outer.id]: true, [inner.id]: true, [shown.id]: true } as const;
    const passing = paint(
      nested,
      view({
        activeId: shown.id,
        taken,
        passed: taken,
        marks: { [outer.id]: true, [inner.id]: true },
      }),
    );
    expect(passing.takenNodes.has(exit.id)).toBe(false);
    expect(passing.takenEdges.has(onward.id)).toBe(false);
    const ended = paint(nested, view({ activeId: outer.id, taken, passed: taken }));
    expect(ended.takenEdges.has(onward.id)).toBe(true);
  });

  it("marks the breakpoint on a loop's check and End once the run has ended", () => {
    const p = paint(chart, view({ breakpoint: loop.id, finished: true }));
    expect(p.breakpoint).toBe(findNodeId(loop.id, "check"));
    expect(p.takenNodes.has(findNodeId(null, "end"))).toBe(true);
  });
});
