import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { each as eachDef } from "./each";
import { ast, eventTypes, runAll, varData, createProgramWithInputs, hints } from "./testing";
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

  it("one loop event per pass carrying the variable's place and the value", () => {
    const stmt = each("i", range(num(2)), [assign("x", v("i"))]);
    const result = runAll(program([stmt]));
    expect(eventTypes(result.events)).toEqual([
      "enter",
      "loop",
      "enter",
      "write",
      "loop",
      "enter",
      "write",
    ]);
    expect(result.events[1]).toEqual({
      type: "loop",
      nodeId: stmt.id,
      ref: { var: "i" },
      value: { t: "int", v: 0 },
    });
    expect(varData(result, "x")).toBe(1);
    expect(result.done).toEqual({ type: "done", events: 7, loops: 2 });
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
    expect(eachDef.chart).toEqual({ each: { var: "var", values: "values", body: "body" } });
  });
});

describe("Loops (language.md, Semantics)", () => {
  it("the check evaluates values once, at the visit that enters the loop", () => {
    const made = createProgramWithInputs({ n: 3 }, [
      each("i", range(v("n")), [assign("n", bin("+", v("n"), num(1)))]),
    ]);
    expect(runAll(made.program, made.inputs).done).toMatchObject({ loops: 3 });
  });

  it("values that aren't a list, a text, or a range call → E_VALUE naming the loop", () => {
    const stmt = each("x", num(5), []);
    expect(runAll(program([stmt])).done).toMatchObject({
      type: "error",
      error: { nodeId: stmt.id, code: "E_VALUE", params: { op: "each", type: "int" } },
    });
    // Python takes a dict's keys; the block language refuses a dict.
    const made = createProgramWithInputs({ d: { a: 1 } }, [each("x", v("d"), [])]);
    expect(runAll(made.program, made.inputs).done).toMatchObject({
      error: { code: "E_VALUE", params: { op: "each", type: "dict" } },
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

  it("a text gives its characters in order", () => {
    expect(runAll(program([each("x", str("ab"), [print(v("x"))])])).stdout).toEqual(["a", "b"]);
  });

  it("a range call that the values hold gives its numbers one at a time, without building a list", () => {
    const result = runAll(
      program([each("i", range(num(1_000_000_000)), [if_(bin("==", v("i"), num(2)), [brk()])])]),
    );
    expect(result.done).toMatchObject({ type: "done", loops: 3 });
  });

  it("each take finds its target's place again and stores the check's value there", () => {
    // The body moves the target's position, as `k = 1` does in Python's `for nums[k] in range(3)`.
    const made = createProgramWithInputs({ k: 0, nums: [9, 9] }, [
      eachTo(item(v("nums"), v("k")), range(num(3)), [assign("k", num(1))]),
    ]);
    const result = runAll(made.program, made.inputs);
    expect(varData(result, "nums")).toEqual([0, 2]);
    // The place is found before each pass's loop event, which carries it.
    const loops = result.events.filter((event) => event.type === "loop");
    expect(loops.map((event) => event.ref)).toEqual([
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
