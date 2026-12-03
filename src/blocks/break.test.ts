import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { ast, runAll, varData, hints, countPasses } from "./testing";
import { blockNotation } from "./registry";

const { brk, each, range, assign, num, v, while_, bool, program } = ast;

describe("break (blocks.md)", () => {
  it("emits `break`", () => {
    expect(emit(program([while_(bool(true), [brk()])]), {}).code).toBe("while True:\n    break\n");
  });

  it("leaves the innermost loop only", () => {
    const result = runAll(
      program([
        assign("outer", num(0)),
        each("i", range(num(3)), [
          each("j", range(num(3)), [brk(), assign("outer", num(99))]),
          assign("outer", v("i")),
        ]),
      ]),
    );
    expect(varData(result, "outer")).toBe(2);
    expect(countPasses(result.events)).toBe(6);
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("break")).toEqual([]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(brk())).toBe("break");
  });
});
