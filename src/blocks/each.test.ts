import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { each as eachDef } from "./each";
import {
  ast,
  eventTypes,
  runAll,
  varData,
  createProgramWithInputs,
  hints,
  countPasses,
} from "./testing";
import { blockNotation } from "./registry";

const {
  each,
  eachTo,
  range,
  assign,
  assignTo,
  num,
  str,
  bin,
  v,
  item,
  list,
  brk,
  cont,
  if_,
  print,
  program,
  exprStmt,
  method,
} = ast;
const lines = (main: Parameters<typeof program>[0]) =>
  emit(program(main), {}).code.trimEnd().split("\n");

describe("each (blocks.md)", () => {
  it("emits `for <var> in <values>:`, a range as Python's own", () => {
    expect(lines([each("i", range(v("n")), [assign("x", v("i"))])])).toEqual([
      "for i in range(n):",
      "    x = i",
    ]);
    expect(lines([each("i", range(num(1), bin("+", v("n"), num(1))), [])])).toEqual([
      "for i in range(1, n + 1):",
      "    pass",
    ]);
    expect(lines([each("x", v("nums"), [])])[0]).toBe("for x in nums:");
    // The variable is a target, written as the expression it is.
    expect(lines([eachTo(item(v("nums"), num(0)), range(num(3)), [])])[0]).toBe(
      "for nums[0] in range(3):",
    );
  });

  it("its menu offers a count loop, as create() makes it, and a loop over a list", () => {
    expect(eachDef.create()).toMatchObject({
      type: "each",
      var: { type: "var", name: "i" },
      values: { type: "call", fn: "range", args: [] },
      body: [],
    });
    expect(eachDef.menu?.map((entry) => [entry.name, entry.create()])).toMatchObject([
      ["count", { var: { name: "i" }, values: { type: "call", fn: "range", args: [] } }],
      ["list", { var: { name: "x" }, values: { type: "draft", text: "" } }],
    ]);
  });

  it("names its variable from i, j, k over a range, and from x, y, z otherwise (blocks.md, Slots)", () => {
    expect(eachDef.slots[0]).toEqual({
      name: "var",
      role: "target",
      hint: "variable",
      binds: true,
      names: true,
    });
    expect(eachDef.names?.(each("i", range(v("n")), []))).toEqual([
      "i",
      "j",
      "k",
      ..."lmnopqrstuvwxyz".split(""),
    ]);
    expect(eachDef.names?.(each("x", v("nums"), []))).toEqual([
      "x",
      "y",
      "z",
      ..."wvutsrqponmlkjihgfedcba".split(""),
    ]);
  });

  it("each visit of the check emits next, and each take writes the value at the target", () => {
    const stmt = each("i", range(num(2)), [assign("x", v("i"))]);
    const result = runAll(program([stmt]));
    expect(eventTypes(result.events)).toEqual([
      "visit",
      "next",
      "visit",
      "write",
      "visit",
      "write",
      "visit",
      "next",
      "visit",
      "write",
      "visit",
      "write",
      "visit",
      "next",
    ]);
    expect(result.events.slice(0, 4)).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "next", nodeId: stmt.id, value: { t: "int", v: 0 } },
      { type: "visit", node: 3, nodeId: stmt.id },
      { type: "write", nodeId: stmt.id, ref: { var: "i" }, value: { t: "int", v: 0 } },
    ]);
    expect(result.events.at(-1)).toEqual({ type: "next", nodeId: stmt.id });
    expect(varData(result, "x")).toBe(1);
    expect(result.done).toEqual({ type: "done", events: 14, visits: 7 });
  });

  it("break stops and continue skips the rest of the body", () => {
    const result = runAll(
      program([
        assign("acc", num(0)),
        each("i", range(num(10)), [
          if_(bin("==", v("i"), num(1)), [cont()]),
          if_(bin("==", v("i"), num(4)), [brk()]),
          assign("acc", bin("+", v("acc"), v("i"))),
        ]),
      ]),
    );
    expect(varData(result, "acc")).toBe(0 + 2 + 3);
  });

  it("a target whose place fails fails at the loop, at its first pass", () => {
    const stmt = eachTo(item(list(), num(0)), range(num(3)), []);
    expect(runAll(program([stmt])).done).toMatchObject({
      type: "error",
      error: { nodeId: stmt.id, code: "E_INDEX", params: { index: 0, length: 0 } },
    });
    expect(runAll(program([eachTo(item(list(), num(0)), range(num(0)), [])])).done).toMatchObject({
      type: "done",
    });
  });

  it("a loop over values' check and take over `body` (blocks.md, Flow)", () => {
    expect(eachDef.flow).toEqual({ each: { var: "var", values: "values", body: "body" } });
  });
});

describe("Loops (language.md, Semantics)", () => {
  it("the check evaluates values once, at the visit that enters the loop", () => {
    const made = createProgramWithInputs({ n: 3 }, [
      each("i", range(v("n")), [assign("n", bin("+", v("n"), num(1)))]),
    ]);
    expect(countPasses(runAll(made.program, made.inputs).events)).toBe(3);
  });

  it("values that aren't a list, a text, or a range call → E_LOOP_VALUES naming the type", () => {
    const stmt = each("x", num(5), []);
    expect(runAll(program([stmt])).done).toMatchObject({
      type: "error",
      error: { nodeId: stmt.id, code: "E_LOOP_VALUES", params: { type: "int" } },
    });
    // Python takes a dict's keys; the block language refuses a dict.
    const made = createProgramWithInputs({ d: { a: 1 } }, [each("x", v("d"), [])]);
    expect(runAll(made.program, made.inputs).done).toMatchObject({
      error: { code: "E_LOOP_VALUES", params: { type: "dict" } },
    });
  });

  it("a list gives its items from the live list, not a snapshot", () => {
    const made = createProgramWithInputs({ nums: [1, 2, 3] }, [
      assign("acc", num(0)),
      each("x", v("nums"), [
        assign("acc", bin("+", v("acc"), v("x"))),
        if_(bin("==", v("x"), num(1)), [assignTo(item(v("nums"), num(1)), num(20))]),
      ]),
    ]);
    expect(varData(runAll(made.program, made.inputs), "acc")).toBe(1 + 20 + 3);
  });

  it("each check reads the list's length, so appending in the body adds a pass", () => {
    const made = createProgramWithInputs({ nums: [1, 2, 3] }, [
      each("x", v("nums"), [
        print(v("x")),
        if_(bin("==", v("x"), num(1)), [exprStmt(method(v("nums"), "append", num(4)))]),
      ]),
    ]);
    const result = runAll(made.program, made.inputs);
    expect(countPasses(result.events)).toBe(4);
    expect(result.stdout).toEqual(["1", "2", "3", "4"]);
  });

  it("a text gives its characters in order", () => {
    expect(runAll(program([each("x", str("ab"), [print(v("x"))])])).stdout).toEqual(["a", "b"]);
  });

  it("a range call that the values hold gives its numbers one at a time, without building a list", () => {
    const result = runAll(
      program([each("i", range(num(1_000_000_000)), [if_(bin("==", v("i"), num(2)), [brk()])])]),
    );
    expect(result.done.type).toBe("done");
    expect(countPasses(result.events)).toBe(3);
  });

  it("each take finds its target's place again and stores the check's value there", () => {
    // The body moves the target's position, as `k = 1` does in Python's `for nums[k] in range(3)`.
    const made = createProgramWithInputs({ k: 0, nums: [9, 9] }, [
      eachTo(item(v("nums"), v("k")), range(num(3)), [assign("k", num(1))]),
    ]);
    const result = runAll(made.program, made.inputs);
    expect(varData(result, "nums")).toEqual([0, 2]);
    // Each take finds the place before its write, which carries it.
    const writes = result.events.filter(
      (event) => event.type === "write" && event.nodeId === made.program.main[0]?.id,
    );
    expect(writes.map((event) => (event.type === "write" ? event.ref : undefined))).toEqual([
      { heap: expect.any(Number), index: 0 },
      { heap: expect.any(Number), index: 1 },
      { heap: expect.any(Number), index: 1 },
    ]);
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("each")).toEqual(["variable", "values"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(each("i", range(num(1), v("n")), []))).toBe("for {var} in {values}");
  });
});
