import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { whileStmt } from "./while";
import { ast, eventTypes, runAll, varData, createProgramWithInputs, hints } from "./testing";
import { blockNotation } from "./registry";

const { while_, assign, num, bin, v, brk, bool, program } = ast;
const lines = (main: Parameters<typeof program>[0]) =>
  emit(program(main), {}).code.trimEnd().split("\n");

describe("while (blocks.md)", () => {
  it("emits `while <cond>:`", () => {
    expect(
      lines([while_(bin(">", v("k"), num(0)), [assign("k", bin("-", v("k"), num(1)))])]),
    ).toEqual(["while k > 0:", "    k = k - 1"]);
  });

  it("each visit of the diamond ends in the compare of its condition", () => {
    const stmt = while_(bin(">", v("k"), num(0)), [assign("k", bin("-", v("k"), num(1)))]);
    const result = runAll(program([assign("k", num(2)), stmt]));
    expect(eventTypes(result.events)).toEqual([
      "visit",
      "write",
      "visit",
      "compare",
      "visit",
      "write",
      "visit",
      "compare",
      "visit",
      "write",
      "visit",
      "compare",
    ]);
    expect(result.events[2]).toEqual({ type: "visit", node: 3, nodeId: stmt.id });
    expect(varData(result, "k")).toBe(0);
    expect(result.done).toMatchObject({ visits: 6 });
  });

  it("a condition that is no comparison ends in a compare of its own each pass", () => {
    const cond = v("stack");
    const loop = while_(cond, [assign("stack", ast.none())]);
    const made = createProgramWithInputs({ stack: [1] }, [loop]);
    const result = runAll(made.program, made.inputs);
    expect(eventTypes(result.events)).toEqual([
      "visit",
      "compare",
      "visit",
      "write",
      "visit",
      "compare",
    ]);
    const checks = result.events.filter((event) => event.type === "compare");
    expect(checks).toEqual([
      { type: "compare", nodeId: cond.id, result: true },
      { type: "compare", nodeId: cond.id, result: false },
    ]);
  });

  it("break leaves the loop", () => {
    const result = runAll(
      program([
        assign("n", num(0)),
        while_(bool(true), [assign("n", bin("+", v("n"), num(1))), brk()]),
      ]),
    );
    expect(varData(result, "n")).toBe(1);
  });

  it("a loop over `body`, asking `cond`", () => {
    expect(whileStmt.flow).toEqual({ loop: { cond: "cond", body: "body" } });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("while")).toEqual(["condition"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(while_(v("ok"), []))).toBe("{cond}");
  });
});
