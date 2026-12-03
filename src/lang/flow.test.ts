// The flow graph of a routine (`language.md`, Flow graph): its chart nodes in order, the edges
// that a run can take between them, and the regions of the program.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import { toFlowGraph } from "./flow";
import type { FlowGraph, NodeId } from "./types";

const { assign, bin, brk, cont, each, if_, num, print, range, ret, str, v, while_, program } = ast;

const less = (name: string, n: number) => bin("<", v(name), num(n));

/** Each chart node as `<part>` or `<part>:<block>`, in the graph's order. */
const parts = (graph: FlowGraph, names: Record<NodeId, string>) =>
  graph.nodes.map((node) =>
    node.block === null ? node.part : `${node.part}:${names[node.block] ?? node.block}`,
  );

/** Each edge as `<from> > <to>`, written with `parts()`, with its label and `back`. */
const edges = (graph: FlowGraph, names: Record<NodeId, string>) => {
  const named = parts(graph, names);
  return graph.edges.map(
    (edge) =>
      `${named[edge.from]} > ${named[edge.to]}${edge.label ? ` ${edge.label}` : ""}${edge.back ? " back" : ""}`,
  );
};

describe("toFlowGraph", () => {
  it("orders Start, the inputs, each statement's chart nodes, and End, an id being a place", () => {
    const first = assign("x", num(0));
    const step = assign("x", bin("+", v("x"), num(1)));
    const loop = while_(less("x", 3), [step]);
    const graph = toFlowGraph(
      program([first, loop], {
        inputs: [
          { name: "n", kind: "number" },
          { name: "m", kind: "number" },
        ],
      }),
      "main",
    );
    expect(parts(graph, { [first.id]: "first", [step.id]: "step", [loop.id]: "loop" })).toEqual([
      "start",
      "input",
      "input",
      "stmt:first",
      "top:loop",
      "cond:loop",
      "exit:loop",
      "stmt:step",
      "end",
    ]);
    expect(graph.nodes.map((node) => node.id)).toEqual(graph.nodes.map((_, index) => index));
  });

  it("gives a function's Start its function, and no Input chart node", () => {
    const fn = { id: createTestId(), name: "f", params: ["x"], body: [ret(v("x"))] };
    const p = program([], { functions: [fn], inputs: [{ name: "n", kind: "number" }] });
    const graph = toFlowGraph(p, fn.id);
    expect(graph.nodes.map((node) => [node.part, node.block])).toEqual([
      ["start", fn.id],
      ["stmt", fn.body[0]?.id],
      ["end", null],
    ]);
    expect(toFlowGraph(p, "main").nodes.map((node) => node.part)).toEqual([
      "start",
      "input",
      "end",
    ]);
  });

  it("joins a branch's diamond to each region by its answer, and both regions to the merge", () => {
    const yes = print(str("a"));
    const branch = if_(less("x", 1), [yes]);
    const names = { [yes.id]: "yes", [branch.id]: "if" };
    const graph = toFlowGraph(program([assign("x", num(0)), branch]), "main");
    expect(edges(graph, names).slice(1)).toEqual([
      expect.stringMatching(/ > cond:if$/),
      "cond:if > stmt:yes yes",
      "stmt:yes > merge:if",
      "cond:if > merge:if no",
      "merge:if > end",
    ]);
    expect(graph.region[1]).toEqual({
      branch: { cond: 2, yes: [{ node: 4 }], no: [], merge: 3 },
    });
  });

  it("gives no merge to a branch whose two regions end in a jump, and leads a Return to End", () => {
    const one = ret(num(1));
    const two = ret(num(2));
    const branch = if_(less("x", 0), [one], [two]);
    const fn = { id: createTestId(), name: "sign", params: ["x"], body: [branch] };
    const graph = toFlowGraph(program([], { functions: [fn] }), fn.id);
    const names = { [one.id]: "one", [two.id]: "two", [branch.id]: "if", [fn.id]: "f" };
    expect(parts(graph, names)).toEqual(["start:f", "cond:if", "stmt:one", "stmt:two", "end"]);
    expect(edges(graph, names)).toEqual([
      "start:f > cond:if",
      "cond:if > stmt:one yes",
      "cond:if > stmt:two no",
      "stmt:one > end",
      "stmt:two > end",
    ]);
  });

  it("enters a while at its top, returns from its body by a back edge, and leaves at its exit", () => {
    const body = print(v("x"));
    const loop = while_(less("x", 3), [body]);
    const empty = while_(less("x", 0), []);
    const names = { [body.id]: "body", [loop.id]: "loop", [empty.id]: "empty" };
    const graph = toFlowGraph(program([loop, empty]), "main");
    expect(edges(graph, names)).toEqual([
      "start > top:loop",
      "top:loop > cond:loop",
      "cond:loop > stmt:body yes",
      "stmt:body > top:loop back",
      "cond:loop > exit:loop no",
      "exit:loop > top:empty",
      "top:empty > cond:empty",
      // An empty body: the diamond's Yes is the back edge.
      "cond:empty > top:empty yes back",
      "cond:empty > exit:empty no",
      "exit:empty > end",
    ]);
  });

  it("asks a loop over values at its check and stores at its take, before its body", () => {
    const body = print(v("i"));
    const loop = each("i", range(num(3)), [body]);
    const empty = each("j", range(num(2)), []);
    const names = { [body.id]: "body", [loop.id]: "loop", [empty.id]: "empty" };
    const graph = toFlowGraph(program([loop, empty]), "main");
    expect(parts(graph, names).slice(1, 6)).toEqual([
      "top:loop",
      "check:loop",
      "take:loop",
      "exit:loop",
      "stmt:body",
    ]);
    expect(edges(graph, names)).toEqual([
      "start > top:loop",
      "top:loop > check:loop",
      "check:loop > take:loop yes",
      "take:loop > stmt:body",
      "stmt:body > top:loop back",
      "check:loop > exit:loop no",
      "exit:loop > top:empty",
      "top:empty > check:empty",
      "check:empty > take:empty yes",
      "take:empty > top:empty back",
      "check:empty > exit:empty no",
      "exit:empty > end",
    ]);
    expect(graph.region[0]).toEqual({
      loop: { top: 1, check: 2, take: 3, body: [{ node: 5 }], exit: 4 },
    });
  });

  it("leads a break to its loop's exit and a continue to its loop's top by a back edge", () => {
    const skip = cont();
    const stop = brk();
    const inner = each("j", range(num(2)), [stop]);
    const loop = while_(less("i", 9), [if_(less("i", 2), [skip]), inner]);
    const names = { [skip.id]: "skip", [stop.id]: "stop", [inner.id]: "inner", [loop.id]: "loop" };
    const graph = toFlowGraph(program([loop]), "main");
    const drawn = edges(graph, names);
    expect(drawn).toContain("stmt:skip > top:loop back");
    // The innermost loop's exit, which goes on to the outer loop's next pass.
    expect(drawn).toContain("stmt:stop > exit:inner");
    expect(drawn).toContain("exit:inner > top:loop back");
    expect(
      drawn.filter((edge) => edge.startsWith("stmt:skip") || edge.startsWith("stmt:stop")),
    ).toHaveLength(2);
  });

  it("makes a break or continue outside every loop a box with an edge to what follows", () => {
    const stop = brk();
    const skip = cont();
    const after = print(num(1));
    const names = { [stop.id]: "stop", [skip.id]: "skip", [after.id]: "after" };
    const graph = toFlowGraph(program([stop, skip, after]), "main");
    expect(edges(graph, names)).toEqual([
      "start > stmt:stop",
      "stmt:stop > stmt:skip",
      "stmt:skip > stmt:after",
      "stmt:after > end",
    ]);
  });

  it("gives every chart node one edge out, a diamond two, and End none", () => {
    const fn = {
      id: createTestId(),
      name: "f",
      params: ["x"],
      body: [
        each("i", range(v("x")), [
          if_(less("i", 1), [cont()], [if_(less("i", 5), [brk()], [ret(v("i"))])]),
          while_(less("x", 9), []),
        ]),
        if_(less("x", 0), [print(str("a"))]),
        ret(num(0)),
      ],
    };
    const graph = toFlowGraph(program([], { functions: [fn] }), fn.id);
    for (const node of graph.nodes) {
      const leaving = graph.edges.filter((edge) => edge.from === node.id);
      const labels = leaving.map((edge) => edge.label ?? "").toSorted((a, b) => a.localeCompare(b));
      if (node.part === "end") expect(leaving).toEqual([]);
      else if (node.shape === "diamond") expect(labels).toEqual(["no", "yes"]);
      else expect(labels, `${node.part} ${node.id}`).toEqual([""]);
    }
  });

  it("throws for a routine that names no function, rather than giving main's graph", () => {
    expect(() => toFlowGraph(program([print(num(1))]), createTestId())).toThrow();
  });

  it("is built once per Program, and two builds of one program give the same ids", () => {
    const p = program([each("i", range(num(3)), [print(v("i"))])]);
    expect(toFlowGraph(p, "main")).toBe(toFlowGraph(p, "main"));
    expect(toFlowGraph(structuredClone(p), "main")).toEqual(toFlowGraph(p, "main"));
  });
});
