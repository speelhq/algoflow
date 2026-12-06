import { describe, expect, it } from "vitest";
import type { Data } from "@/lang/types";
import { emit } from "@/python/emit";
import { ast, createProgramWithInputs, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { assign, exprStmt, float, list, method, num, v, program } = ast;

/** Runs `nums.sort()` on `nums`. */
const runSort = (nums: Data[]) => {
  const sort = method(v("nums"), "sort");
  const made = createProgramWithInputs({ nums }, [exprStmt(sort)]);
  return { sort, result: runAll(made.program, made.inputs) };
};

describe("method:sort (blocks.md, Methods)", () => {
  it("writes the notation of its table and emits `<obj>.sort()`", () => {
    const sort = method(v("nums"), "sort");
    expect(blockNotation(sort)).toBe("{obj}.sort()");
    expect(emit(program([exprStmt(sort)]), {}).code.trimEnd()).toBe("nums.sort()");
  });

  it("is a method statement of List", () => {
    const def = getBlockDef("method:sort");
    expect([def.shape, def.category, def.statement]).toEqual(["expr", "list", true]);
  });

  it("writes each place whose value changes, in place order, each from where its value stood", () => {
    const { sort, result } = runSort([3, 1, 2]);
    expect(varData(result, "nums")).toEqual([1, 2, 3]);
    const at = (index: number) => ({ heap: 1, index });
    expect(result.events.slice(1)).toEqual([
      { type: "write", nodeId: sort.id, ref: at(0), value: { t: "int", v: 1 }, from: at(1) },
      { type: "write", nodeId: sort.id, ref: at(1), value: { t: "int", v: 2 }, from: at(2) },
      { type: "write", nodeId: sort.id, ref: at(2), value: { t: "int", v: 3 }, from: at(0) },
    ]);
  });

  it("takes each `from` from the written places, so a place keeping its value is no `from`", () => {
    // Python's sort moves the 2 of place 0 to place 2, but place 2 holds a 2 already.
    const { result } = runSort([2, 3, 2, 1, 0]);
    expect(varData(result, "nums")).toEqual([0, 1, 2, 2, 3]);
    const moves = result.events.flatMap((event) =>
      event.type === "write" && "index" in event.ref && event.from && "index" in event.from
        ? [[event.ref.index, event.from.index]]
        : [],
    );
    expect(moves).toEqual([
      [0, 4],
      [1, 3],
      [3, 0],
      [4, 1],
    ]);
  });

  it("a sorted list emits no write", () => {
    expect(runSort([1, 2, 2]).result.events.map((event) => event.type)).toEqual(["visit"]);
  });

  it("a list of one item compares nothing, whatever the item", () => {
    const { result } = runSort([[1]]);
    expect(result.done.type).toBe("done");
    expect(result.events.map((event) => event.type)).toEqual(["visit"]);
  });
});

describe("method:sort, Semantics (language.md, Lists)", () => {
  it("keeps equal items in their order, and an equal value of another type is not the same", () => {
    const set = assign("nums", list(num(2), float(2), num(1)));
    const result = runAll(program([set, exprStmt(method(v("nums"), "sort"))]));
    expect(result.state.heap.get(1)).toEqual({
      type: "list",
      items: [
        { t: "int", v: 1 },
        { t: "int", v: 2 },
        { t: "float", v: 2 },
      ],
    });
    const froms = result.events.flatMap((event) =>
      event.type === "write" && event.from && "index" in event.from ? [event.from.index] : [],
    );
    // 2 stays before 2.0; the place of 2.0 keeps a value equal to it, but of another type.
    expect(froms).toEqual([2, 0, 1]);
  });

  it("orders texts, and fails on items that `<` can't order → E_TYPE", () => {
    expect(varData(runSort(["b", "a"]).result, "nums")).toEqual(["a", "b"]);
    const { sort, result } = runSort([1, "a"]);
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: sort.id, code: "E_TYPE", params: { left: "int", right: "str" } },
    });
  });
});
