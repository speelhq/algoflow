// Kinds known before the program runs.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import { isParseError, parse } from "@/python/parse";
import { dataKind, exprKind, firstSetters, kindsAt, variableKinds } from "./kinds";
import type { Expr, Kind } from "./types";

const { assign, bin, num, str, v, each, range, print, program, swap } = ast;

function parseExpr(python: string): Expr {
  const parsed = parse(python);
  if (isParseError(parsed)) throw new Error(python);
  return parsed;
}

const known = new Map<string, Kind>([
  ["n", "number"],
  ["s", "text"],
  ["ok", "truefalse"],
  ["xs", "list"],
  ["d", "dict"],
]);
const kind = (python: string) => exprKind(parseExpr(python), known);

describe("kinds", () => {
  it("literals, unary operators, and the builtins give their kinds", () => {
    expect(["1", "2.5", '"a"', "True", "None"].map(kind)).toEqual([
      "number",
      "number",
      "text",
      "truefalse",
      "none",
    ]);
    expect([kind("not n"), kind("-n")]).toEqual(["truefalse", "number"]);
    expect(["abs(s)", "int(s)", "float(n)", "random.randint(1, 6)", "str(n)"].map(kind)).toEqual([
      "number",
      "number",
      "number",
      "number",
      "text",
    ]);
    expect([kind("max(s, n)"), kind("min(n, s)"), kind("max(q, n)")]).toEqual([
      "text",
      "number",
      undefined,
    ]);
    expect(kind("f(1)")).toBeUndefined();
  });

  it("a list is a list, its count and sum numbers, and an item has no kind", () => {
    expect(["[]", "[1, s]", "len(xs)", "len(s)", "sum(xs)"].map(kind)).toEqual([
      "list",
      "list",
      "number",
      "number",
      "number",
    ]);
    expect([kind("xs[0]"), kind("[1, 2][0]"), kind("xs[0] + 1")]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("binop by its operator and, where they settle it, its values", () => {
    expect(["n < 1", "s == n", "n in xs"].map(kind)).toEqual([
      "truefalse",
      "truefalse",
      "truefalse",
    ]);
    expect(["ok and ok", "ok or n", "n and n"].map(kind)).toEqual([
      "truefalse",
      undefined,
      "number",
    ]);
    expect(["s + s", "n + n", "ok + ok", "n + s", "xs + xs"].map(kind)).toEqual([
      "text",
      "number",
      undefined,
      undefined,
      "list",
    ]);
    expect(["xs * n", "n * s", "n * n", "q * n"].map(kind)).toEqual([
      "list",
      "text",
      "number",
      "number",
    ]);
    expect(["n - 1", "q % 2", "n // 2", "n ** 2", "n / 2"].map(kind)).toEqual(
      Array(5).fill("number"),
    );
  });

  it("an input's declared kind, an assignment's value, a loop's values; a parameter has none", () => {
    const loopI = each("i", range(v("n")), [assign("twice", bin("*", v("i"), num(2)))]);
    const loopK = each("k", range(num(2)), []);
    const loopC = each("c", str("abc"), []);
    const loopX = each("x", v("words"), []);
    const p = program(
      [
        assign("total", num(0)),
        assign("total", bin("+", v("total"), num(1))),
        loopI,
        assign("unknown", ast.call("f", num(1))),
        assign("copy", v("total")),
        loopK,
        loopC,
        loopX,
      ],
      {
        inputs: [
          { name: "n", kind: "number" },
          { name: "words", kind: "list" },
          { name: "counts", kind: "dict" },
        ],
        functions: [{ id: "fun000000001", name: "f", params: ["x"], body: [print(v("x"))] }],
      },
    );
    const kinds = variableKinds(p, "main");
    expect(Object.fromEntries([...kinds].filter(([key]) => typeof key === "string"))).toEqual({
      n: "number",
      words: "list",
      counts: "dict",
      total: "number",
      twice: "number",
      copy: "number",
    });
    // Each loop's variable is the loop's own (`language.md`, Scope, Variables).
    expect([loopI, loopK, loopC, loopX].map((loop) => kinds.get(loop))).toEqual([
      "number",
      "number",
      "text",
      undefined,
    ]);
    expect(variableKinds(p, "fun000000001").size).toBe(0);
    expect(dataKind({ $float: 2 })).toBe("number");
  });

  it("gives each of two loops of one name the kind of its own values", () => {
    const overList = print(v("x"));
    const overText = print(v("x"));
    const p = program(
      [each("x", v("nums"), [overList]), each("x", str("abc"), [overText]), print(v("nums"))],
      { inputs: [{ name: "nums", kind: "list" }] },
    );
    expect(Object.fromEntries(kindsAt(p, overList.id))).toEqual({ nums: "list" });
    expect(Object.fromEntries(kindsAt(p, overText.id))).toEqual({ x: "text", nums: "list" });
  });

  it("gives a variable that the routine assigns later its kind, as the name list offers it", () => {
    const first = assign("total", num(0));
    const p = program([first, assign("count", num(5))]);
    expect(Object.fromEntries(kindsAt(p, first.id))).toEqual({ total: "number", count: "number" });
  });

  it("gives a variable no kind when its values have two kinds, None included", () => {
    const mixed = program([assign("x", num(0)), assign("x", str("a"))]);
    expect(variableKinds(mixed, "main").has("x")).toBe(false);
    const best = program([assign("best", ast.none()), assign("best", num(5))]);
    expect(variableKinds(best, "main").has("best")).toBe(false);
    const input = program([assign("n", str("a"))], { inputs: [{ name: "n", kind: "number" }] });
    expect(variableKinds(input, "main").has("n")).toBe(false);
  });

  it("takes a swap's other target as a value of each variable it names", () => {
    const numbers = program([assign("a", num(0)), assign("b", num(1)), swap(v("a"), v("b"))]);
    expect(Object.fromEntries(variableKinds(numbers, "main"))).toEqual({
      a: "number",
      b: "number",
    });
    const mixed = program([assign("a", num(0)), assign("b", str("x")), swap(v("a"), v("b"))]);
    expect(variableKinds(mixed, "main").size).toBe(0);
    // An item has no kind, so the variable it swaps with has none.
    const item = program([
      assign("a", num(0)),
      assign("xs", ast.list()),
      swap(v("a"), ast.item(v("xs"), num(0))),
    ]);
    expect(Object.fromEntries(variableKinds(item, "main"))).toEqual({ xs: "list" });
  });

  it("decides in rounds a variable whose values read variables", () => {
    // `y` is left out of the first round, which hasn't decided `x` yet.
    const later = program([assign("y", v("x")), assign("x", num(0))]);
    expect(Object.fromEntries(variableKinds(later, "main"))).toEqual({ x: "number", y: "number" });
    // Two variables that read only each other are never decided, so they have no kind.
    const circle = program([assign("a", v("b")), assign("b", v("a"))]);
    expect(variableKinds(circle, "main").size).toBe(0);
    // A value that reads a variable never decided counts once the rounds stop, with no kind.
    const unread = program([
      assign("x", num(0)),
      assign("x", bin("+", v("x"), v("y"))),
      assign("y", v("y")),
    ]);
    expect(variableKinds(unread, "main").size).toBe(0);
    // A range gives numbers whatever its bounds read.
    const count = each("i", range(v("n")), []);
    const loop = program([assign("n", v("n")), count]);
    expect([...variableKinds(loop, "main")]).toEqual([[count, "number"]]);
    // `x` is a number until `y` is decided a text, and then has two kinds.
    const turns = program([assign("x", num(0)), assign("y", str("a")), assign("x", v("y"))]);
    expect(Object.fromEntries(variableKinds(turns, "main"))).toEqual({ y: "text" });
  });

  it("names the statement that first sets each variable", () => {
    const first = assign("x", num(1));
    const p = program([first, assign("x", num(2))]);
    expect(firstSetters(p, "main").get("x")).toBe(first);
  });

  it("has no variables for a routine that names no function", () => {
    expect(() => variableKinds(program([]), createTestId())).toThrow();
  });
});
