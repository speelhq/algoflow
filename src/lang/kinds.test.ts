// Kinds known before the program runs.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import { isParseError, parse } from "@/python/parse";
import { dataKind, exprKind, firstSetters, kindsAt } from "./kinds";
import type { Expr, InputDecl, Kind, Stmt } from "./types";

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

/** The kinds at a statement after `stmts`, as an object. */
function kindsAtEnd(stmts: Stmt[], inputs: InputDecl[] = []): Record<string, string> {
  const end = print(num(0));
  return Object.fromEntries(kindsAt(program([...stmts, end], { inputs }), end.id));
}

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
    const inI = print(v("i"));
    const inK = print(v("k"));
    const inC = print(v("c"));
    const inX = print(v("x"));
    const inF = print(v("x"));
    const end = print(num(0));
    const p = program(
      [
        assign("total", num(0)),
        assign("total", bin("+", v("total"), num(1))),
        each("i", range(v("n")), [assign("twice", bin("*", v("i"), num(2))), inI]),
        assign("unknown", ast.call("f", num(1))),
        assign("copy", v("total")),
        each("k", range(num(2)), [inK]),
        each("c", str("abc"), [inC]),
        each("x", v("words"), [inX]),
        end,
      ],
      {
        inputs: [
          { name: "n", kind: "number" },
          { name: "words", kind: "list" },
          { name: "counts", kind: "dict" },
        ],
        functions: [{ id: "fun000000001", name: "f", params: ["x"], body: [inF] }],
      },
    );
    const outside = {
      n: "number",
      words: "list",
      counts: "dict",
      total: "number",
      twice: "number",
      copy: "number",
    };
    expect(Object.fromEntries(kindsAt(p, end.id))).toEqual(outside);
    // Each loop's variable is the loop's own, and visible only inside it (`language.md`, Scope).
    expect(Object.fromEntries(kindsAt(p, inI.id))).toEqual({ ...outside, i: "number" });
    expect(kindsAt(p, inK.id).get("k")).toBe("number");
    expect(kindsAt(p, inC.id).get("c")).toBe("text");
    expect(kindsAt(p, inX.id).has("x")).toBe(false);
    expect(kindsAt(p, inF.id).size).toBe(0);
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

  it("gives a loop's variable over a list no kind inside it, though the routine assigns its name a text", () => {
    const inside = print(v("x"));
    const p = program([
      assign("nums", ast.list(num(1), num(2))),
      each("x", v("nums"), [inside]),
      assign("x", str("a")),
    ]);
    expect(Object.fromEntries(kindsAt(p, inside.id))).toEqual({ nums: "list" });
  });

  it("gives a variable that the routine assigns later its kind, as the name list offers it", () => {
    const first = assign("total", num(0));
    const p = program([first, assign("count", num(5))]);
    expect(Object.fromEntries(kindsAt(p, first.id))).toEqual({ total: "number", count: "number" });
  });

  it("gives a variable no kind when its values have two kinds, None included", () => {
    expect(kindsAtEnd([assign("x", num(0)), assign("x", str("a"))])).toEqual({});
    expect(kindsAtEnd([assign("best", ast.none()), assign("best", num(5))])).toEqual({});
    const inputs = [{ name: "n", kind: "number" as const }];
    expect(kindsAtEnd([assign("n", str("a"))], inputs)).toEqual({});
  });

  it("takes a swap's other target as a value of each variable it names", () => {
    const numbers = [assign("a", num(0)), assign("b", num(1)), swap(v("a"), v("b"))];
    expect(kindsAtEnd(numbers)).toEqual({ a: "number", b: "number" });
    expect(kindsAtEnd([assign("a", num(0)), assign("b", str("x")), swap(v("a"), v("b"))])).toEqual(
      {},
    );
    // An item has no kind, so the variable it swaps with has none.
    const item = [
      assign("a", num(0)),
      assign("xs", ast.list()),
      swap(v("a"), ast.item(v("xs"), num(0))),
    ];
    expect(kindsAtEnd(item)).toEqual({ xs: "list" });
  });

  it("decides in rounds a variable whose values read variables", () => {
    // `y` is left out of the first round, which hasn't decided `x` yet.
    expect(kindsAtEnd([assign("y", v("x")), assign("x", num(0))])).toEqual({
      x: "number",
      y: "number",
    });
    // Two variables that read only each other are never decided, so they have no kind.
    expect(kindsAtEnd([assign("a", v("b")), assign("b", v("a"))])).toEqual({});
    // A value that reads a variable never decided counts once the rounds stop, with no kind.
    const unread = [
      assign("x", num(0)),
      assign("x", bin("+", v("x"), v("y"))),
      assign("y", v("y")),
    ];
    expect(kindsAtEnd(unread)).toEqual({});
    // A range gives numbers whatever its bounds read.
    const inside = print(v("i"));
    const loop = program([assign("n", v("n")), each("i", range(v("n")), [inside])]);
    expect(Object.fromEntries(kindsAt(loop, inside.id))).toEqual({ i: "number" });
    // `x` is a number until `y` is decided a text, and then has two kinds.
    const turns = [assign("x", num(0)), assign("y", str("a")), assign("x", v("y"))];
    expect(kindsAtEnd(turns)).toEqual({ y: "text" });
  });

  it("names the statement that first sets each variable", () => {
    const first = assign("x", num(1));
    const p = program([first, assign("x", num(2))]);
    expect(firstSetters(p, "main").get("x")).toBe(first);
  });

  it("has no kinds at a statement that the program doesn't hold", () => {
    expect(() => kindsAt(program([]), createTestId())).toThrow();
  });
});
