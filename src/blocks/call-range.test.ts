import { describe, expect, it } from "vitest";
import { emit, unparse } from "@/python/emit";
import { ast, evalExpr, runAll } from "./testing";
import { blockNotation } from "./registry";

const { call, float, neg, num, print, program, str, v } = ast;

describe("builtin range (blocks.md)", () => {
  it("emits `list(range(<args>))` outside a loop's values, and unparse writes `range(<args>)`", () => {
    expect(emit(program([print(call("range", num(3)))]), {}).code).toBe("print(list(range(3)))\n");
    expect(unparse(call("range", num(1), v("n")))).toBe("range(1, n)");
  });

  it("emits no event of its own", () => {
    expect(evalExpr(call("range", v("n")), { n: 2 }).events).toEqual([]);
  });
});

describe("Ranges (language.md, Semantics)", () => {
  it("gives the ints from start up to stop, stop left out, by step; a negative step counts down", () => {
    expect(evalExpr(call("range", num(3))).data).toEqual([0, 1, 2]);
    expect(evalExpr(call("range", num(5), num(0), neg(num(2)))).data).toEqual([5, 3, 1]);
    expect(evalExpr(call("range", num(2), num(5))).data).toEqual([2, 3, 4]);
    expect(evalExpr(call("range", num(5), num(2))).data).toEqual([]);
  });

  it("an argument that isn't an int → E_VALUE naming range and the type", () => {
    const e = call("range", float(1));
    expect(evalExpr(e).done).toMatchObject({
      type: "error",
      error: { nodeId: e.id, code: "E_VALUE", params: { op: "call:range", type: "float" } },
    });
    expect(evalExpr(call("range", num(0), str("3"))).done).toMatchObject({
      error: { code: "E_VALUE", params: { type: "str" } },
    });
  });

  it("step 0 → E_RANGE_STEP", () => {
    const e = call("range", num(1), num(5), num(0));
    expect(evalExpr(e).done).toMatchObject({
      type: "error",
      error: { nodeId: e.id, code: "E_RANGE_STEP" },
    });
  });

  it("outside a loop's values, range gives a new list", () => {
    expect(runAll(program([print(call("range", num(3)))])).stdout).toEqual(["[0, 1, 2]"]);
  });

  it("more than 1,000,000 values outside a loop's values → E_RANGE_SIZE with the count", () => {
    const e = call("range", num(10_000_000));
    expect(evalExpr(e).done).toMatchObject({
      type: "error",
      error: { nodeId: e.id, code: "E_RANGE_SIZE", params: { count: 10_000_000 } },
    });
    expect(evalExpr(call("range", num(1_000_000))).done.type).toBe("done");
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("writes each argument given, as Python's range takes them", () => {
    expect(blockNotation(call("range", num(3)))).toBe("range({a})");
    expect(blockNotation(call("range", num(1), num(3)))).toBe("range({a}, {b})");
    expect(blockNotation(call("range", num(1), num(3), num(2)))).toBe("range({a}, {b}, {c})");
  });
});
