// The traversal by slots: a statement's drafts, an argument by its parameter, a diamond's
// condition, the statements inside each compound statement, and a routine's statements.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import {
  findCondition,
  conditionOperands,
  diamondExprs,
  allExprs,
  draftSlots,
  draftText,
  findRoutineDef,
  getRoutineDef,
  paramArg,
  routineStmts,
} from "./walk";

const { assign, num, bin, v, if_, each, range, while_, print, call, empty, draft, program } = ast;

describe("draftSlots", () => {
  it("lists the drafts in a statement's slots, with their slots and their texts", () => {
    const variable = empty();
    const loop = ast.eachTo(variable, range(v("n")), []);
    const item = empty();
    const typed = draft("abs(");
    const shown = print(num(1), item, typed);
    expect(draftSlots(loop)).toEqual([{ slot: "var", role: "target", expr: variable, text: "" }]);
    expect(draftSlots(shown)).toEqual([
      { slot: "args", role: "exprs", index: 1, expr: item, text: "" },
      { slot: "args", role: "exprs", index: 2, expr: typed, text: "abs(" },
    ]);
    expect(draftSlots(assign("x", bin("+", v("n"), num(1))))).toEqual([]);
  });

  it("lists the drafts in the parts of a method that a statement wraps, named as its lines", () => {
    const list = empty();
    const value = draft("x y");
    const insert = ast.exprStmt(ast.method(list, "insert", num(0), value));
    expect(draftSlots(insert)).toEqual([
      { slot: "obj", role: "expr", expr: list, text: "" },
      { slot: "value", role: "expr", expr: value, text: "x y" },
    ]);
    // A call declares no lines, so the statement's own slot holds its draft.
    const typed = draft("greet(");
    expect(draftSlots(ast.exprStmt(typed))).toEqual([
      { slot: "expr", role: "expr", expr: typed, text: "greet(" },
    ]);
  });
});

describe("draftText", () => {
  it("is a draft's text, and undefined for any other value", () => {
    expect(draftText(draft("1 +"))).toBe("1 +");
    expect(draftText(empty())).toBe("");
    expect(draftText(num(1))).toBeUndefined();
  });
});

describe("paramArg", () => {
  it("finds the argument a builtin's parameter takes, with its position", () => {
    const a = v("a");
    const b = num(2);
    const max = call("max", a, b);
    expect(paramArg(max, "a")).toEqual({ arg: a, index: 0 });
    expect(paramArg(max, "b")).toEqual({ arg: b, index: 1 });
    expect(paramArg(max, "c")).toBeUndefined();
    expect(paramArg(call("max", a), "b")).toBeUndefined();
    expect(paramArg(v("x"), "a")).toBeUndefined();
  });
});

describe("findCondition, conditionOperands, and diamondExprs", () => {
  it("findCondition gives the condition a branch or a checked loop asks, by its declared slot", () => {
    const asked = v("ok");
    const branch = if_(asked, []);
    const counted = each("i", range(num(3)), [branch]);
    expect(findCondition(branch)).toEqual({ slot: "cond", expr: asked });
    expect(findCondition(counted)).toBeUndefined();
    expect(findCondition(print(v("i")))).toBeUndefined();
  });

  it("conditionOperands splits a condition at each and and or outside parentheses", () => {
    const [mod4, mod100, mod400] = [4, 100, 400].map((n) =>
      bin("==", bin("%", v("y"), num(n)), num(0)),
    );
    if (!mod4 || !mod100 || !mod400) throw new Error("no comparisons");
    // `y % 4 == 0 and y % 100 == 0 or y % 400 == 0`
    expect(conditionOperands(bin("or", bin("and", mod4, mod100), mod400))).toEqual([
      mod4,
      mod100,
      mod400,
    ]);
    // `(a or b) and c`: the `or` is in parentheses, so it is one operand.
    const either = bin("or", v("a"), v("b"));
    const last = v("c");
    expect(conditionOperands(bin("and", either, last))).toEqual([either, last]);
    // `a or (b or c)`: an `or` on the right of an `or` is in parentheses.
    const right = bin("or", v("b"), v("c"));
    const nested = bin("or", v("a"), right);
    expect(conditionOperands(nested).at(-1)).toBe(right);
    const less = bin("<", v("i"), v("n"));
    expect(conditionOperands(less)).toEqual([less]);
  });

  it("diamondExprs gives every expression of a condition its statement and the mark it gives", () => {
    const inner = bin("<", v("a"), v("b"));
    const negated = ast.not(inner);
    const within = bin("in", v("x"), v("items"));
    const cond = bin("or", bin("and", v("found"), negated), within);
    const loop = while_(cond, [print(bin("<", v("i"), num(1)))]);
    const single = bin("<", v("i"), num(3));
    const branch = if_(single, []);
    const p = program([loop, each("i", range(num(3)), [branch])]);
    const found = diamondExprs(p);
    expect([...found.keys()]).toEqual([...allExprs(cond), ...allExprs(single)].map((e) => e.id));
    expect(found.get(cond.id)).toEqual({ stmt: loop.id, mark: "diamond" });
    expect(found.get(within.id)).toEqual({ stmt: loop.id, mark: "comparison" });
    // `not (a < b)` gets no mark, nor the comparison inside it.
    expect(found.get(negated.id)).toEqual({ stmt: loop.id, mark: null });
    expect(found.get(inner.id)).toEqual({ stmt: loop.id, mark: null });
    // A condition of one operand gets no comparison's mark.
    expect(found.get(single.id)).toEqual({ stmt: branch.id, mark: "diamond" });
    expect(diamondExprs(p)).toBe(found);
  });
});

describe("routines", () => {
  it("finds a routine's function, or main, and nothing for a routine that names no function", () => {
    const fn = { id: "fun000000004", name: "main", params: [], body: [] };
    const p = program([], { functions: [fn] });
    expect(findRoutineDef(p, "main")).toBe("main");
    expect(findRoutineDef(p, fn.id)).toBe(p.functions[0]);
    expect(findRoutineDef(p, createTestId())).toBeUndefined();
    expect(getRoutineDef(p, fn.id)).toBe(p.functions[0]);
    expect(() => getRoutineDef(p, createTestId())).toThrow();
    expect(routineStmts(p, "main")).toBe(p.main);
    expect(routineStmts(p, getRoutineDef(p, fn.id))).toBe(p.functions[0]?.body);
  });
});
