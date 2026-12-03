// Visible steps (`interpreter.md`, Steps and batches): one visit of a chart node with every event
// of it, a visit that a call splits taking one step up to its `call` and one after the `return`.
import { describe, expect, it } from "vitest";
import { ast, createTestId, createProgramWithInputs, runAll } from "@/blocks/testing";
import { toFlowGraph } from "@/lang/flow";
import type { Data, Program } from "@/lang/types";
import { isDone } from "@/runtime/outcome";
import { run } from "@/runtime/run";
import type { Done } from "@/runtime/types";
import { createSteps, type Step } from "./steps";

const { assign, bin, call, each, exprStmt, item, num, print, range, ret, swap, v, program } = ast;

/** Every step of the run, then its end. */
function stepsThrough(p: Program, inputs: Record<string, Data> = {}): { all: Step[]; end: Done } {
  const steps = createSteps(run(p, inputs, 1), p);
  const all: Step[] = [];
  for (;;) {
    const next = steps.next();
    if (isDone(next)) return { all, end: next };
    all.push(next);
  }
}

const types = (step: Step | undefined) => step?.events.map((event) => event.type);

describe("steps (interpreter.md, Steps and batches)", () => {
  it("a step is one visit with every event of it, its reads and both writes of a swap included", () => {
    const stmt = swap(item(v("nums"), num(0)), item(v("nums"), num(2)));
    const made = createProgramWithInputs({ nums: [1, 2, 3] }, [stmt]);
    const { all, end } = stepsThrough(made.program, made.inputs);
    expect(all.map(types)).toEqual([["visit", "read", "read", "write", "write"]]);
    expect(all[0]).toMatchObject({ node: 2, visit: true });
    expect(end.type).toBe("done");
  });

  it("each visit of a loop's check and take is a step of its own", () => {
    const p = program([each("i", range(num(2)), [print(v("i"))])]);
    const parts = toFlowGraph(p, "main").nodes;
    const { all } = stepsThrough(p);
    expect(all.map((step) => parts[step.node]?.part)).toEqual([
      "check",
      "take",
      "stmt",
      "check",
      "take",
      "stmt",
      "check",
    ]);
    expect(all.map(types)).toEqual([
      ["visit", "next"],
      ["visit", "write"],
      ["visit", "print"],
      ["visit", "next"],
      ["visit", "write"],
      ["visit", "print"],
      ["visit", "next"],
    ]);
  });

  it("a call splits its visit: a step up to the call, the body's steps, and a step after the return", () => {
    const f = { id: createTestId(), name: "f", params: [], body: [ret(num(2))] };
    const stmt = assign("x", bin("+", call("f"), num(1)));
    const p = program([stmt], { functions: [f] });
    const { all } = stepsThrough(p);
    expect(all.map(types)).toEqual([["visit", "call"], ["visit", "return"], ["write"]]);
    // The return box is chart node 1 of `f`; the step after the return goes on with the visit
    // that made the call, chart node 1 of `main`.
    expect(all.map((step) => [step.node, step.visit])).toEqual([
      [1, true],
      [1, true],
      [1, false],
    ]);
  });

  it("a step after a call to an empty body is at the called routine's End", () => {
    const f = { id: createTestId(), name: "f", params: [], body: [] };
    const p = program([exprStmt(call("f"))], { functions: [f] });
    const { all } = stepsThrough(p);
    expect(all.map(types)).toEqual([["visit", "call"], ["return"]]);
    expect(all[1]?.node).toBe(toFlowGraph(p, f.id).nodes.length - 1);
  });

  it("the failing visit's step ends with the error, which ends the run", () => {
    const p = program([print(num(1)), print(item(v("nums"), num(5)))]);
    const made = createProgramWithInputs({ nums: [1] }, p.main);
    const { all, end } = stepsThrough(made.program, made.inputs);
    expect(all.map(types)).toEqual([["visit", "print"], ["visit"]]);
    expect(end).toMatchObject({ type: "error", error: { code: "E_INDEX" } });
  });

  it("the steps hold every event of the run once, in order", () => {
    const made = createProgramWithInputs({ i: 0, nums: [1, 9] }, [
      swap(v("i"), item(v("nums"), v("i"))),
      each("k", range(num(2)), [print(v("k"))]),
    ]);
    const events = runAll(made.program, made.inputs).events;
    const { all } = stepsThrough(made.program, made.inputs);
    expect(all.flatMap((step) => step.events)).toEqual(events);
  });
});
