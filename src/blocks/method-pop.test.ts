import { describe, expect, it } from "vitest";
import type { Data, Expr } from "@/lang/types";
import { emit } from "@/python/emit";
import { ast, createProgramWithInputs, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { assign, exprStmt, float, method, neg, num, v, program } = ast;

/** Runs `taken = nums.pop(...)` on `nums`. */
const runPop = (nums: Data[], ...args: Expr[]) => {
  const pop = method(v("nums"), "pop", ...args);
  const made = createProgramWithInputs({ nums }, [assign("taken", pop)]);
  return { pop, result: runAll(made.program, made.inputs) };
};

describe("method:pop (blocks.md, Methods)", () => {
  it("writes the notation of its table and emits `<obj>.pop()` / `<obj>.pop(<i>)`", () => {
    const last = method(v("nums"), "pop");
    const at = method(v("nums"), "pop", num(0));
    expect([blockNotation(last), blockNotation(at)]).toEqual(["{obj}.pop()", "{obj}.pop({i})"]);
    expect(emit(program([exprStmt(last), exprStmt(at)]), {}).code.trimEnd()).toBe(
      "nums.pop()\nnums.pop(0)",
    );
  });

  it("is the value list's Take the last item after a list, with no kind", () => {
    const def = getBlockDef("method:pop");
    expect([def.shape, def.category, def.statement, def.yields]).toEqual([
      "expr",
      "list",
      undefined,
      undefined,
    ]);
    expect(def.entries).toEqual([{ name: "", group: "items", on: ["list"] }]);
  });

  it("takes the last item as its value, with a remove of the place it leaves", () => {
    const { pop, result } = runPop([4, 9, 2]);
    expect([varData(result, "taken"), varData(result, "nums")]).toEqual([2, [4, 9]]);
    expect(result.events.slice(1)).toEqual([
      { type: "remove", nodeId: pop.id, ref: { heap: 1, index: 2 }, value: { t: "int", v: 2 } },
      {
        type: "write",
        nodeId: expect.any(String),
        ref: { var: "taken" },
        value: { t: "int", v: 2 },
      },
    ]);
  });
});

describe("method:pop, Semantics (language.md, Lists)", () => {
  it("pop(i) takes the item at i, a negative i counted from the end", () => {
    const first = runPop([4, 9, 2], num(0));
    expect([varData(first.result, "taken"), varData(first.result, "nums")]).toEqual([4, [9, 2]]);
    const second = runPop([4, 9, 2], neg(num(2)));
    expect(varData(second.result, "taken")).toBe(9);
    expect(second.result.events.at(1)).toMatchObject({ ref: { heap: 1, index: 1 } });
  });

  it("a position out of range → E_INDEX; one that isn't an int → E_TYPE", () => {
    const { pop, result } = runPop([4, 9], num(2));
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: pop.id, code: "E_INDEX", params: { index: 2, length: 2 } },
    });
    expect(runPop([4, 9], float(1)).result.done).toMatchObject({
      error: { code: "E_TYPE", params: { left: "list", right: "float" } },
    });
  });
});

describe("method:pop, errors", () => {
  it("an empty list → E_POP_EMPTY, whatever the position", () => {
    const { pop, result } = runPop([]);
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: pop.id, code: "E_POP_EMPTY" },
    });
    expect(runPop([], num(5)).result.done).toMatchObject({ error: { code: "E_POP_EMPTY" } });
  });
});
