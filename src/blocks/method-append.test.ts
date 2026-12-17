import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import type { Data, Stmt } from "@/lang/types";
import { ast, createProgramWithInputs, hints, runAll, varData } from "./testing";
import { blockNotation, getBlockDef, getEditorLines } from "./registry";

const { assign, bin, exprStmt, item, list, method, num, program, str, v } = ast;
const runWith = (values: Record<string, Data>, main: Stmt[]) => {
  const made = createProgramWithInputs(values, main);
  return runAll(made.program, made.inputs);
};

describe("method append (blocks.md, Methods)", () => {
  it("writes `{obj}.append({value})` and emits `<obj>.append(<value>)`", () => {
    const stmt = exprStmt(method(v("nums"), "append", num(5)));
    expect(blockNotation(method(v("nums"), "append", num(5)))).toBe("{obj}.append({value})");
    expect(emit(program([stmt]), {}).code.trimEnd()).toBe("nums.append(5)");
  });

  it("writes an operation that holds the list in parentheses, as Python binds it", () => {
    const stmt = exprStmt(method(bin("+", v("a"), v("b")), "append", num(1)));
    expect(emit(program([stmt]), {}).code.trimEnd()).toBe("(a + b).append(1)");
  });

  it("is a statement of `Lists` whose list is a receiver of a list, hinted `list`", () => {
    const def = getBlockDef("method:append");
    expect(def).toMatchObject({ shape: "expr", statement: true, category: "lists" });
    expect(hints("method:append")).toEqual(["list", undefined]);
    expect(def.slots.find((slot) => slot.name === "obj")).toMatchObject({ kind: "list" });
    expect(def.params).toEqual([{ name: "value" }]);
    expect(getEditorLines(method(v("nums"), "append", num(5)))).toEqual(["{obj}.append({value})"]);
  });

  it("creates the call with an empty list and an empty value", () => {
    expect(getBlockDef("method:append").create()).toMatchObject({
      type: "method",
      name: "append",
      obj: { type: "draft", text: "" },
      args: [{ type: "draft", text: "" }],
    });
  });

  it("adds the value as the last item, with its `insert` at the new item's place", () => {
    const call = method(v("nums"), "append", num(5));
    const stmt = exprStmt(call);
    const result = runWith({ nums: [1, 2] }, [stmt]);
    expect(varData(result, "nums")).toEqual([1, 2, 5]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "insert", nodeId: call.id, ref: { heap: 1, index: 2 }, value: { t: "int", v: 5 } },
    ]);
  });

  it("reads the list before the value, as Python does", () => {
    const first = item(v("lists"), num(0));
    const value = item(v("nums"), num(1));
    const call = method(first, "append", value);
    const result = runWith({ lists: [[]], nums: [3, 4] }, [exprStmt(call)]);
    expect(varData(result, "lists")).toEqual([[4]]);
    expect(result.events.map((event) => event.type === "read" && event.nodeId)).toEqual([
      false,
      first.id,
      value.id,
      false,
    ]);
  });

  it("a value that isn't a list → E_VALUE before the value is evaluated", () => {
    // Reading `never`, which holds no value, would fail with E_UNDEFINED.
    const call = method(v("n"), "append", v("never"));
    const result = runWith({ n: 3 }, [exprStmt(call)]);
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: call.id, code: "E_VALUE", params: { name: "append", type: "int" } },
    });
  });

  it("a text has no append either → E_VALUE", () => {
    const call = method(str("ab"), "append", num(1));
    expect(runAll(program([exprStmt(call)])).done).toMatchObject({
      type: "error",
      error: { code: "E_VALUE", params: { name: "append", type: "str" } },
    });
  });

  it("appends to a list that another variable shares", () => {
    const result = runAll(
      program([
        assign("a", list()),
        assign("b", v("a")),
        exprStmt(method(v("b"), "append", num(1))),
      ]),
    );
    expect(varData(result, "a")).toEqual([1]);
  });
});
