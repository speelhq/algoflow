// The runner walks each routine's flow graph (`interpreter.md`, Runner): a visit at each chart node
// that isn't a junction, a terminal, or an input, along the edges that the answers choose; a
// loop's values taken anew each time it is entered; a call's events around its frame.
import { describe, expect, it } from "vitest";
import { ast, createTestId, findVisitOffGraph, runAll } from "@/blocks/testing";
import { toFlowGraph } from "@/lang/flow";
import type { Program } from "@/lang/types";
import { run } from "./run";
import type { Event } from "./types";

const { assign, bin, brk, call, cont, each, exprStmt, if_, num, print, range, ret, v, program } =
  ast;

/** The parts of the chart nodes that the run visits, in order. */
function visitedParts(p: Program, events: readonly Event[]): string[] {
  const nodes = toFlowGraph(p, "main").nodes;
  return events.flatMap((event) =>
    event.type === "visit" ? [nodes[event.node]?.part ?? "none"] : [],
  );
}

describe("walking the flow graph (interpreter.md, Runner)", () => {
  it("visits a branch's diamond and then only the region its answer labels", () => {
    const p = program([
      assign("x", num(1)),
      if_(bin("==", v("x"), num(1)), [print(v("x"))], [print(num(0))]),
      print(num(2)),
    ]);
    const result = runAll(p);
    expect(visitedParts(p, result.events)).toEqual(["stmt", "cond", "stmt", "stmt"]);
    expect(result.stdout).toEqual(["1", "2"]);
    expect(findVisitOffGraph(p, result.events)).toBeUndefined();
  });

  it("passes the junctions, so a break and a continue are visits of their boxes", () => {
    const p = program([
      each("i", range(num(4)), [
        if_(bin("==", v("i"), num(1)), [cont()]),
        if_(bin("==", v("i"), num(2)), [brk()]),
        print(v("i")),
      ]),
    ]);
    const result = runAll(p);
    expect(result.stdout).toEqual(["0"]);
    expect(findVisitOffGraph(p, result.events)).toBeUndefined();
    const graph = toFlowGraph(p, "main");
    const boxes = result.events.flatMap((event) =>
      event.type === "visit" && graph.nodes[event.node]?.part === "stmt" ? [event.nodeId] : [],
    );
    const [loop] = p.main;
    const body = loop?.type === "each" ? loop.body : [];
    const jump = (index: number) => {
      const stmt = body[index];
      return stmt?.type === "if" ? stmt.then[0]?.id : undefined;
    };
    expect(boxes).toEqual([body[2]?.id, jump(0), jump(1)]);
  });

  it("takes a loop's values anew each time the loop is entered, and goes on with them along a back edge", () => {
    const made = program([each("i", range(num(3)), [each("j", range(v("i")), [print(v("j"))])])]);
    const result = runAll(made);
    expect(result.stdout).toEqual(["0", "0", "1"]);
    const nexts = result.events.filter((event) => event.type === "next");
    // The outer loop takes 0, 1, 2 and ends; the inner loop is entered at each outer pass.
    expect(nexts).toHaveLength(4 + (1 + 2 + 3));
    expect(findVisitOffGraph(made, result.events)).toBeUndefined();
  });

  it("returns the value that a return gave, or None, when the walk reaches End", () => {
    const fn = { id: createTestId(), name: "f", params: [], body: [ret(num(4))] };
    const none = { id: createTestId(), name: "g", params: [], body: [exprStmt(num(1))] };
    const p = program([assign("a", call("f")), assign("b", call("g"))], { functions: [fn, none] });
    const result = runAll(p);
    const returns = result.events.filter((event) => event.type === "return");
    expect(returns.map((event) => (event.type === "return" ? event.value : null))).toEqual([
      { t: "int", v: 4 },
      { t: "none" },
    ]);
    expect(findVisitOffGraph(p, result.events)).toBeUndefined();
  });

  it("drops a loop's variable from the frame where its No or a break leaves the loop", () => {
    const p = program([
      assign("total", num(0)),
      each("i", range(num(3)), [assign("total", bin("+", v("total"), v("i")))]),
      each("j", range(num(5)), [if_(bin("==", v("j"), num(1)), [brk()])]),
    ]);
    const runner = run(p, {}, 1);
    const names = () => [...(runner.state().frames[0]?.vars.keys() ?? [])];
    let event = runner.next();
    while (
      !("type" in event && event.type === "write" && "var" in event.ref && event.ref.var === "i")
    )
      event = runner.next();
    expect(names()).toEqual(["total", "i"]);
    const result = runAll(p);
    expect([...(result.state.frames[0]?.vars.keys() ?? [])]).toEqual(["total"]);
  });
});

describe("calls (interpreter.md, Runner, Calls)", () => {
  it("emits call before it pushes the frame, and return before it pops it", () => {
    const fn = { id: createTestId(), name: "f", params: [], body: [ret(num(1))] };
    const runner = run(program([exprStmt(call("f"))], { functions: [fn] }), {}, 1);
    const routines = () => runner.state().frames.map((frame) => frame.routine);
    let event = runner.next();
    while (event.type !== "call") event = runner.next();
    expect(routines()).toEqual(["main"]);
    while (event.type !== "return") event = runner.next();
    expect(routines()).toEqual(["main", fn.id]);
    runner.next();
    expect(routines()).toEqual(["main"]);
  });
});
