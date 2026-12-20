import { describe, expect, it } from "vitest";
import { unparse } from "@/python/emit";
import type { Data, Expr, Stmt } from "@/lang/types";
import { ast, hints, runAll, varData, createProgramWithInputs } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { bool, exprStmt, float, item, method, neg, num, v } = ast;
const runWith = (values: Record<string, Data>, main: Stmt[]) => {
  const made = createProgramWithInputs(values, main);
  return runAll(made.program, made.inputs);
};
/** `nums` after `nums.insert(<position>, 5)` on `nums`. */
const insertInto = (nums: Data, position: Expr) =>
  varData(runWith({ nums }, [exprStmt(method(v("nums"), "insert", position, num(5)))]), "nums");

describe("method insert (blocks.md, Methods)", () => {
  it("emits `<obj>.insert(<position>, <value>)`", () => {
    expect(unparse(method(v("nums"), "insert", num(0), v("x")))).toBe("nums.insert(0, x)");
  });

  it("emits its insert with the new item's place and value, after its expressions' events", () => {
    const value = item(v("nums"), num(-1));
    const call = method(v("nums"), "insert", num(1), value);
    const stmt = exprStmt(call);
    const result = runWith({ nums: [7, 8] }, [stmt]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "read", nodeId: value.id, refs: [{ heap: 1, index: 1 }] },
      {
        type: "insert",
        nodeId: call.id,
        ref: { heap: 1, index: 1 },
        value: { t: "int", v: 8 },
      },
    ]);
    expect(varData(result, "nums")).toEqual([7, 8, 8]);
  });
});

describe("insert, Semantics (language.md, Lists)", () => {
  it("adds the value before the item at the position; a negative one counts from the end; one past either end adds at that end", () => {
    expect(insertInto([1, 2], num(1))).toEqual([1, 5, 2]);
    expect(insertInto([1, 2], neg(num(1)))).toEqual([1, 5, 2]);
    expect(insertInto([1, 2], num(9))).toEqual([1, 2, 5]);
    expect(insertInto([1, 2], neg(num(9)))).toEqual([5, 1, 2]);
  });

  it("a position that isn't an int → E_TYPE, as a list index", () => {
    const cases: Array<[Expr, string]> = [
      [float(1), "float"],
      [bool(true), "bool"],
    ];
    for (const [position, type] of cases) {
      const call = method(v("nums"), "insert", position, num(5));
      expect(runWith({ nums: [1, 2] }, [exprStmt(call)]).done).toMatchObject({
        type: "error",
        error: { nodeId: call.id, code: "E_TYPE", params: { left: "list", right: type } },
      });
    }
  });

  it("on a value that isn't a list → E_VALUE naming insert and the type", () => {
    const call = method(v("n"), "insert", num(0), num(5));
    expect(runWith({ n: 3 }, [exprStmt(call)]).done).toMatchObject({
      type: "error",
      error: { nodeId: call.id, code: "E_VALUE", params: { name: "insert", type: "int" } },
    });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("writes its line, its receiver's hint the kind it is on (blocks.md, Editor lines; Slots)", () => {
    expect(getBlockDef("method:insert").lines).toEqual(["{obj}.insert({position}, {value})"]);
    expect(hints("method:insert")).toEqual(["list", undefined]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(method(v("nums"), "insert", num(0), num(5)))).toBe(
      "{obj}.insert({position}, {value})",
    );
  });
});
