import { describe, expect, it } from "vitest";
import type { Data, Expr } from "@/lang/types";
import { validate } from "@/lang/validate";
import { emit } from "@/python/emit";
import { ast, createProgramWithInputs, hints, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { del, item, num, v, program } = ast;

/** Runs `del <target>` with the inputs `values`. */
const runDelete = (values: Record<string, Data>, target: Expr) => {
  const stmt = del(target);
  const made = createProgramWithInputs(values, [stmt]);
  return { stmt, result: runAll(made.program, made.inputs) };
};

describe("delete (blocks.md, Statements)", () => {
  it("writes the notation of its table, emits `del <target>`, and declares its hint", () => {
    const stmt = del(item(v("nums"), v("i")));
    expect(blockNotation(stmt)).toBe("del {target}");
    expect(emit(program([stmt]), {}).code.trimEnd()).toBe("del nums[i]");
    expect(hints("delete")).toEqual(["item"]);
    expect(getBlockDef("delete").category).toBe("list");
  });

  it("removes the item at the position, with a remove of the place it leaves", () => {
    const target = item(v("nums"), num(0));
    const { stmt, result } = runDelete({ nums: [4, 9, 2] }, target);
    expect(varData(result, "nums")).toEqual([9, 2]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      { type: "remove", nodeId: stmt.id, ref: { heap: 1, index: 0 }, value: { t: "int", v: 4 } },
    ]);
  });

  it("its slot doesn't bind: the list it reads must be visible", () => {
    const stmt = del(item(v("nums"), num(0)));
    expect(validate(program([stmt]))).toMatchObject([{ code: "E_UNDEFINED" }]);
  });
});

describe("delete, errors", () => {
  it("a position out of range → E_INDEX at the statement", () => {
    const { stmt, result } = runDelete({ nums: [4] }, item(v("nums"), num(1)));
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: stmt.id, code: "E_INDEX", params: { index: 1, length: 1 } },
    });
  });
});
