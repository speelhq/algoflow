import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { blockNotation, menuBlockDefs } from "./registry";
import { CATEGORIES } from "./categories";
import { ast, eventTypes, runAll, hints } from "./testing";

const { exprStmt, call, num, bin, program } = ast;

describe("expr (blocks.md)", () => {
  it("is not in the block menu", () => {
    const listed = CATEGORIES.flatMap((category) => menuBlockDefs(category));
    expect(listed.some((def) => def.key === "expr")).toBe(false);
  });

  it("emits the expression alone", () => {
    expect(emit(program([exprStmt(call("abs", num(-1)))]), {}).code).toBe("abs(-1)\n");
  });

  it("evaluates the expression for its events and discards the value", () => {
    const stmt = exprStmt(bin("<", num(1), num(2)));
    const result = runAll(program([stmt]));
    expect(eventTypes(result.events)).toEqual(["visit", "compare"]);
    expect(result.state.frames[0]?.vars.size).toBe(0);
  });

  it("a failing expression fails the statement", () => {
    const stmt = exprStmt(bin("/", num(1), num(0)));
    expect(runAll(program([stmt])).done).toMatchObject({
      type: "error",
      error: { code: "E_DIV_ZERO" },
    });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("expr")).toEqual(["call"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(exprStmt(call("f")))).toBe("{expr}");
  });
});
