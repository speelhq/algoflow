import { describe, expect, it } from "vitest";
import type { FunctionDef } from "@/lang/types";
import { emit } from "@/python/emit";
import { ast, runAll, varData, hints, countPasses } from "./testing";
import { blockNotation } from "./registry";

const { call, num, bin, v, assign, ret, each, range, if_, program } = ast;

describe("return (blocks.md)", () => {
  it("emits `return <value>` or `return`", () => {
    const fn: FunctionDef = {
      id: "f0000000000f",
      name: "f",
      params: [],
      body: [if_(v("ok"), [ret(num(1))]), ret()],
    };
    expect(emit(program([], { functions: [fn] }), {}).code).toBe(
      "def f():\n    if ok:\n        return 1\n    return\n",
    );
  });

  it("leaves the function from inside a loop with the value", () => {
    const first: FunctionDef = {
      id: "f0000000000f",
      name: "first_even",
      params: ["n"],
      body: [
        each("i", range(v("n")), [if_(bin("==", bin("%", v("i"), num(2)), num(0)), [ret(v("i"))])]),
        ret(num(-1)),
      ],
    };
    const result = runAll(
      program([assign("r", call("first_even", num(5)))], { functions: [first] }),
    );
    expect(varData(result, "r")).toBe(0);
    expect(result.done.type).toBe("done");
    expect(countPasses(result.events)).toBe(1);
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("return")).toEqual(["value"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(ret(v("x")))).toBe("return {value}");
    expect(blockNotation(ret())).toBe("return {value}");
  });
});
