import { describe, expect, it } from "vitest";
import { validate } from "@/lang/validate";
import { emit } from "@/python/emit";
import { parse } from "@/python/parse";
import { ast, createProgramWithInputs, runAll, varData } from "./testing";
import { blockNotation, getBlockDef } from "./registry";

const { assign, exprStmt, item, method, num, v, program } = ast;

describe("method:append (blocks.md, Methods)", () => {
  it("writes the notation of its table and emits `<obj>.append(<x>)`", () => {
    const append = method(v("nums"), "append", num(5));
    expect(blockNotation(append)).toBe("{obj}.append({x})");
    expect(emit(program([exprStmt(append)]), {}).code.trimEnd()).toBe("nums.append(5)");
  });

  it("is a method statement of List, its receiver an atom", () => {
    const def = getBlockDef("method:append");
    expect([def.shape, def.category, def.statement]).toEqual(["expr", "list", true]);
    expect(def.slots[0]).toEqual({ name: "obj", role: "expr", atom: true });
  });

  it("parses back from its Python", () => {
    expect(parse("nums.append(5)")).toMatchObject({
      type: "method",
      obj: { type: "var", name: "nums" },
      name: "append",
      args: [{ type: "num", value: 5 }],
    });
  });

  it("adds the item after the last, with an insert at its place", () => {
    const append = method(v("nums"), "append", num(5));
    const stmt = exprStmt(append);
    const made = createProgramWithInputs({ nums: [1, 2] }, [stmt]);
    const result = runAll(made.program, made.inputs);
    expect(varData(result, "nums")).toEqual([1, 2, 5]);
    expect(result.events).toEqual([
      { type: "visit", node: 2, nodeId: stmt.id },
      {
        type: "insert",
        nodeId: append.id,
        ref: { heap: 1, index: 2 },
        value: { t: "int", v: 5 },
      },
    ]);
    expect(result.done).toEqual({ type: "done", events: 2, visits: 1 });
  });
});

describe("method:append, Semantics (language.md, Lists)", () => {
  it("adds the item to the one list that every name of it holds", () => {
    const made = createProgramWithInputs({ nums: [1] }, [
      assign("b", v("nums")),
      exprStmt(method(v("b"), "append", num(2))),
    ]);
    const result = runAll(made.program, made.inputs);
    expect(varData(result, "b")).toEqual([1, 2]);
    expect(varData(result, "nums")).toEqual([1, 2]);
  });
});

describe("method:append, errors", () => {
  it("a receiver that isn't a list → E_VALUE, before its argument is evaluated", () => {
    // Its argument would fail with E_INDEX if it were evaluated first.
    const append = method(v("n"), "append", item(v("nums"), num(5)));
    const made = createProgramWithInputs({ n: 3, nums: [] }, [exprStmt(append)]);
    const result = runAll(made.program, made.inputs);
    expect(result.done).toMatchObject({
      type: "error",
      error: { nodeId: append.id, code: "E_VALUE", params: { op: "method:append", type: "int" } },
    });
  });

  it("a wrong count of arguments → E_ARITY", () => {
    const stmt = exprStmt(method(v("nums"), "append"));
    const made = createProgramWithInputs({ nums: [] }, [stmt]);
    expect(validate(made.program)).toEqual([
      { nodeId: stmt.id, code: "E_ARITY", params: { name: "append", expected: 1, got: 0 } },
    ]);
  });
});
