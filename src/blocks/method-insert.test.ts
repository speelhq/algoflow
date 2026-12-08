import { describe, expect, it } from "vitest";
import type { Data, Expr } from "@/lang/types";
import { emit } from "@/python/emit";
import { ast, createProgramWithInputs, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { bin, bool, exprStmt, float, method, neg, num, str, v, program } = ast;

/** Runs `nums.insert(i, x)` on `nums`. */
const runInsert = (nums: Data[], i: Expr, x: Expr) => {
  const insert = method(v("nums"), "insert", i, x);
  const made = createProgramWithInputs({ nums }, [exprStmt(insert)]);
  return { insert, result: runAll(made.program, made.inputs) };
};

describe("method:insert (blocks.md, Methods)", () => {
  it("writes the notation of its table and emits `<obj>.insert(<i>, <x>)`", () => {
    const insert = method(v("nums"), "insert", num(0), num(5));
    expect(blockNotation(insert)).toBe("{obj}.insert({i}, {x})");
    expect(emit(program([exprStmt(insert)]), {}).code.trimEnd()).toBe("nums.insert(0, 5)");
    // The receiver binds as an atom.
    const joined = method(bin("+", v("a"), v("b")), "insert", num(0), num(5));
    expect(emit(program([exprStmt(joined)]), {}).code.trimEnd()).toBe("(a + b).insert(0, 5)");
  });

  it("is a method statement of List", () => {
    const def = getBlockDef("method:insert");
    expect([def.shape, def.category, def.statement]).toEqual(["expr", "list", true]);
  });

  it("puts the item before the position, with an insert at its place", () => {
    const { insert, result } = runInsert([1, 2, 3], num(1), str("a"));
    expect(varData(result, "nums")).toEqual([1, "a", 2, 3]);
    expect(result.events.slice(1)).toEqual([
      {
        type: "insert",
        nodeId: insert.id,
        ref: { heap: 1, index: 1 },
        value: { t: "str", v: "a" },
      },
    ]);
    expect(result.done).toEqual({ type: "done", events: 2, visits: 1 });
  });
});

describe("method:insert, Semantics (language.md, Lists)", () => {
  it("puts the item before the position", () => {
    const { result } = runInsert([1, 2], num(1), num(9));
    expect(varData(result, "nums")).toEqual([1, 9, 2]);
  });

  it("a negative position counts from the end", () => {
    const { result } = runInsert([1, 2], neg(num(1)), num(9));
    expect(varData(result, "nums")).toEqual([1, 9, 2]);
  });

  it("a position past either end puts the item at that end, the insert at its real place", () => {
    const past = runInsert([1, 2], num(5), num(9));
    expect(varData(past.result, "nums")).toEqual([1, 2, 9]);
    expect(past.result.events.at(-1)).toMatchObject({ ref: { heap: 1, index: 2 } });
    const before = runInsert([1, 2], neg(num(5)), num(9));
    expect(varData(before.result, "nums")).toEqual([9, 1, 2]);
    expect(before.result.events.at(-1)).toMatchObject({ ref: { heap: 1, index: 0 } });
  });

  it("a position that isn't an int → E_TYPE", () => {
    const { insert, result } = runInsert([1, 2], float(1), num(9));
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: insert.id, code: "E_TYPE", params: { left: "list", right: "float" } },
    });
  });

  it("a bool isn't a number for a position → E_TYPE (interpreter.md, Errors)", () => {
    const { insert, result } = runInsert([1, 2], bool(true), num(9));
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: insert.id, code: "E_TYPE", params: { left: "list", right: "bool" } },
    });
  });
});
