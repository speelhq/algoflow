import { describe, expect, it } from "vitest";
import { emit, unparse } from "@/python/emit";
import type { Data, Stmt } from "@/lang/types";
import { ast, hints, runAll, varData, createProgramWithInputs } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { bin, exprStmt, item, method, num, v, program } = ast;
const runWith = (values: Record<string, Data>, main: Stmt[]) => {
  const made = createProgramWithInputs(values, main);
  return runAll(made.program, made.inputs);
};

describe("method append (blocks.md, Methods)", () => {
  it("emits `<obj>.append(<value>)`, parenthesizing an operation in its receiver", () => {
    expect(unparse(method(v("nums"), "append", num(5)))).toBe("nums.append(5)");
    expect(unparse(method(item(v("rows"), num(0)), "append", v("x")))).toBe("rows[0].append(x)");
    const sum = bin("+", v("a"), v("b"));
    expect(emit(program([exprStmt(method(sum, "append", num(1)))]), {}).code.trimEnd()).toBe(
      "(a + b).append(1)",
    );
  });

  it("emits its insert with the new item's place and value, after its expressions' events", () => {
    const position = item(v("nums"), num(0));
    const call = method(v("nums"), "append", position);
    const stmt = exprStmt(call);
    const result = runWith({ nums: [7, 8] }, [stmt]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "read", nodeId: position.id, refs: [{ heap: 1, index: 0 }] },
      {
        type: "insert",
        nodeId: call.id,
        ref: { heap: 1, index: 2 },
        value: { t: "int", v: 7 },
      },
    ]);
    expect(varData(result, "nums")).toEqual([7, 8, 7]);
    expect(result.done).toEqual({ type: "done", events: 3, visits: 1 });
  });
});

describe("append, Semantics (language.md, Lists)", () => {
  it("adds the value after the last item", () => {
    const result = runWith({ nums: [1, 2] }, [exprStmt(method(v("nums"), "append", num(5)))]);
    expect(varData(result, "nums")).toEqual([1, 2, 5]);
  });

  it("on a value that isn't a list → E_VALUE naming append and the type, before its value", () => {
    const call = method(v("n"), "append", num(5));
    expect(runWith({ n: 3 }, [exprStmt(call)]).done).toMatchObject({
      type: "error",
      error: { nodeId: call.id, code: "E_VALUE", params: { name: "append", type: "int" } },
    });
    // Python finds the method on the receiver before it evaluates the value, so `n[0]` never runs.
    const first = method(v("n"), "append", item(v("n"), num(0)));
    expect(runWith({ n: 3 }, [exprStmt(first)]).done).toMatchObject({
      type: "error",
      error: { nodeId: first.id, code: "E_VALUE" },
    });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("writes its line, its receiver's hint the kind it is on (blocks.md, Editor lines; Slots)", () => {
    expect(getBlockDef("method:append").lines).toEqual(["{obj}.append({value})"]);
    expect(hints("method:append")).toEqual(["list", undefined]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(method(v("nums"), "append", num(5)))).toBe("{obj}.append({value})");
  });
});
