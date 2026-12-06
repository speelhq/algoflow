import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { ast, createProgramWithInputs, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { assign, assignTo, exprStmt, item, method, num, v, program } = ast;

describe("method:copy (blocks.md, Methods)", () => {
  it("writes the notation of its table and emits `<obj>.copy()`", () => {
    const copy = method(v("nums"), "copy");
    expect(blockNotation(copy)).toBe("{obj}.copy()");
    expect(emit(program([assign("other", copy)]), {}).code.trimEnd()).toBe("other = nums.copy()");
  });

  it("is the value list's Copy of the list after a list, and gives a list", () => {
    const def = getBlockDef("method:copy");
    expect(def.entries).toEqual([{ name: "", group: "items", on: ["list"] }]);
    expect(def.yields?.(method(v("nums"), "copy"), () => undefined)).toBe("list");
  });

  it("gives a new list of the same items, and emits no event of its own", () => {
    const set = assign("other", method(v("nums"), "copy"));
    const made = createProgramWithInputs({ nums: [1, 2] }, [
      set,
      exprStmt(method(v("other"), "append", num(3))),
    ]);
    const result = runAll(made.program, made.inputs);
    expect([varData(result, "nums"), varData(result, "other")]).toEqual([
      [1, 2],
      [1, 2, 3],
    ]);
    expect(result.events.slice(0, 2).map((event) => event.type)).toEqual(["visit", "write"]);
  });
});

describe("method:copy, Semantics (language.md, Lists)", () => {
  it("copies one list level: an item that is a list is shared", () => {
    const made = createProgramWithInputs({ grid: [[1], [2]] }, [
      assign("other", method(v("grid"), "copy")),
      assignTo(item(item(v("other"), num(0)), num(0)), num(9)),
    ]);
    const result = runAll(made.program, made.inputs);
    expect(varData(result, "grid")).toEqual([[9], [2]]);
  });
});
