import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { ast, eventTypes, runAll, varData, hints } from "./testing";
import { blockNotation, createAssignment } from "./registry";

const { assign, assignTo, num, bin, v, program } = ast;
const lines = (main: Parameters<typeof program>[0]) =>
  emit(program(main), {}).code.trimEnd().split("\n");

describe("assign (blocks.md)", () => {
  it("emits `<target> = <value>`", () => {
    expect(lines([assign("x", bin("+", num(1), num(2)))])).toEqual(["x = 1 + 2"]);
    expect(lines([assignTo(ast.item(v("xs"), num(0)), num(9))])).toEqual(["xs[0] = 9"]);
    // An item target is written by its block, its list parenthesized as its slot declares.
    const sum = bin("+", v("a"), v("b"));
    expect(lines([assignTo(ast.item(sum, num(0)), num(9))])).toEqual(["(a + b)[0] = 9"]);
  });

  it("visit then write, and the variable is set", () => {
    const stmt = assign("x", num(5));
    const result = runAll(program([stmt]));
    expect(eventTypes(result.events)).toEqual(["visit", "write"]);
    expect(result.events[1]).toEqual({
      type: "write",
      nodeId: stmt.id,
      ref: { var: "x" },
      value: { t: "int", v: 5 },
    });
    expect(varData(result, "x")).toBe(5);
    expect(result.done).toEqual({ type: "done", events: 2, visits: 1 });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("assign")).toEqual(["variable", "value"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(assign("total", num(0)))).toBe("{target} ← {value}");
  });
});

describe("createAssignment (blocks.md, Statements)", () => {
  it("makes the assignment that stores a value at a target", () => {
    const target = v("x");
    const value = num(1);
    const made = createAssignment(target, value);
    expect(made).toMatchObject({ type: "assign", target, value });
    expect(lines([made])).toEqual(["x = 1"]);
  });
});
