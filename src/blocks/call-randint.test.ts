import { describe, expect, it } from "vitest";
import { emit, unparse } from "@/python/emit";
import { ast, evalExpr, runAll, varData } from "./testing";
import { blockNotation } from "./registry";

const { call, num, float, str, assign, each, range, program } = ast;

describe("builtin randint (blocks.md)", () => {
  it("emits `random.randint(<a>, <b>)` and adds `import random`", () => {
    expect(unparse(call("randint", num(1), num(6)))).toBe("random.randint(1, 6)");
    expect(emit(program([assign("d", call("randint", num(1), num(6)))]), {}).code).toBe(
      "import random\n\nd = random.randint(1, 6)\n",
    );
  });

  it("inclusive int draws, recorded in draws(), identical for the same seed", () => {
    const prog = program([
      each("i", range(num(50)), [assign("d", call("randint", num(1), num(3)))]),
    ]);
    const a = runAll(prog, {}, 7);
    const b = runAll(prog, {}, 7);
    expect(a.draws).toHaveLength(50);
    expect(a.draws.every((d) => Number.isInteger(d) && d >= 1 && d <= 3)).toBe(true);
    expect(new Set(a.draws).size).toBe(3);
    expect(a.draws).toEqual(b.draws);
    expect(varData(a, "d")).toBe(a.draws[49]);
    expect(runAll(prog, {}, 8).draws).not.toEqual(a.draws);
  });

  it("a bound that is no int → E_TYPE, naming the types of both bounds", () => {
    expect(evalExpr(call("randint", float(1), num(2))).done).toMatchObject({
      type: "error",
      error: { code: "E_TYPE", params: { left: "float", right: "int" } },
    });
    expect(evalExpr(call("randint", num(1), str("2"))).done).toMatchObject({
      type: "error",
      error: { code: "E_TYPE", params: { left: "int", right: "str" } },
    });
  });

  it("randint(5, 1) → E_EMPTY_RANGE, as CPython's empty range", () => {
    expect(evalExpr(call("randint", num(5), num(1))).done).toMatchObject({
      type: "error",
      error: { code: "E_EMPTY_RANGE", params: { a: 5, b: 1 } },
    });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("writes the notation of its table", () => {
    expect(blockNotation(call("randint", num(1), num(6)))).toBe("random.randint({a}, {b})");
  });
});
