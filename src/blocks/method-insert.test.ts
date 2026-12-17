import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import type { Data, Expr, Stmt } from "@/lang/types";
import { ast, createProgramWithInputs, hints, runAll, varData } from "./testing";
import { blockNotation, getBlockDef, getEditorLines } from "./registry";

const { bool, exprStmt, float, method, neg, num, program, v } = ast;
const runWith = (values: Record<string, Data>, main: Stmt[]) => {
  const made = createProgramWithInputs(values, main);
  return runAll(made.program, made.inputs);
};
/** `nums` after `nums.insert(position, 5)` on `[1, 2]`. */
const insertedAt = (position: Expr) =>
  varData(
    runWith({ nums: [1, 2] }, [exprStmt(method(v("nums"), "insert", position, num(5)))]),
    "nums",
  );

describe("method insert (blocks.md, Methods)", () => {
  it("writes `{obj}.insert({position}, {value})` and emits `<obj>.insert(<position>, <value>)`", () => {
    const call = method(v("bits"), "insert", num(0), v("b"));
    expect(blockNotation(call)).toBe("{obj}.insert({position}, {value})");
    expect(emit(program([exprStmt(call)]), {}).code.trimEnd()).toBe("bits.insert(0, b)");
  });

  it("is a statement of `Lists` whose list is a receiver of a list, hinted `list`", () => {
    const def = getBlockDef("method:insert");
    expect(def).toMatchObject({ shape: "expr", statement: true, category: "lists" });
    expect(hints("method:insert")).toEqual(["list", undefined]);
    expect(def.params).toEqual([{ name: "position" }, { name: "value" }]);
    expect(getEditorLines(method(v("nums"), "insert", num(0), num(5)))).toEqual([
      "{obj}.insert({position}, {value})",
    ]);
  });

  it("creates the call with an empty list, an empty position, and an empty value", () => {
    expect(getBlockDef("method:insert").create()).toMatchObject({
      obj: { type: "draft", text: "" },
      args: [
        { type: "draft", text: "" },
        { type: "draft", text: "" },
      ],
    });
  });

  it("puts the value before the item at the position, with its `insert` there", () => {
    const call = method(v("nums"), "insert", num(1), num(5));
    const stmt = exprStmt(call);
    const result = runWith({ nums: [1, 2] }, [stmt]);
    expect(varData(result, "nums")).toEqual([1, 5, 2]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "insert", nodeId: call.id, ref: { heap: 1, index: 1 }, value: { t: "int", v: 5 } },
    ]);
  });

  it("counts a negative position from the end, and puts the value at the nearer end past either end, as Python does", () => {
    expect(insertedAt(num(0))).toEqual([5, 1, 2]);
    expect(insertedAt(neg(num(1)))).toEqual([1, 5, 2]);
    expect(insertedAt(num(9))).toEqual([1, 2, 5]);
    expect(insertedAt(neg(num(9)))).toEqual([5, 1, 2]);
  });

  it("a position that isn't an int → E_TYPE, a bool included", () => {
    for (const [position, type] of [
      [float(1), "float"],
      [bool(true), "bool"],
    ] as const) {
      const call = method(v("nums"), "insert", position, num(5));
      expect(runWith({ nums: [1, 2] }, [exprStmt(call)]).done).toMatchObject({
        type: "error",
        error: { nodeId: call.id, code: "E_TYPE", params: { left: "list", right: type } },
      });
    }
  });

  it("a value that isn't a list → E_VALUE", () => {
    const call = method(v("d"), "insert", num(0), num(5));
    expect(runWith({ d: { a: 1 } }, [exprStmt(call)]).done).toMatchObject({
      type: "error",
      error: { nodeId: call.id, code: "E_VALUE", params: { name: "insert", type: "dict" } },
    });
  });
});
