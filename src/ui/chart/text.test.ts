// Notation as the chart writes it; a value as the blocks write it.
import { describe, expect, it } from "vitest";
import type { Expr } from "@/lang/types";
import { ast, createProgramWithInputs } from "@/blocks/testing";
import { allExprs } from "@/lang/walk";
import { isParseError, parse } from "@/python/parse";
import { PRECEDENCE } from "@/python/precedence";
import { run } from "@/runtime/run";
import {
  assignmentText,
  dataText,
  exprSpans,
  exprText,
  loopPartSpans,
  inputSpans,
  joinSpans,
  placeholderValue,
  slotSpans,
  conditionLines,
  holdsDraft,
  notationSpans,
  notationText,
  templateWithHints,
  valueText,
} from "./text";
import { notationTokens } from "@/blocks/registry";

const {
  assign,
  assignTo,
  num,
  str,
  bool,
  bin,
  neg,
  not,
  v,
  print,
  each,
  range,
  if_,
  while_,
  call,
  ret,
  empty,
  program,
} = ast;

const { item } = ast;

/** A program that defines no function. */
const P = program([]);

function parseExpr(python: string): Expr {
  const parsed = parse(python);
  if (isParseError(parsed)) throw new Error(python);
  return parsed;
}

describe("notationTokens and placeholderValue", () => {
  it("reads a template or a notation as its own text and placeholders, in order", () => {
    expect(notationTokens("{target} ← {value}")).toEqual([
      { placeholder: "target" },
      { text: " ← " },
      { placeholder: "value" },
    ]);
    expect(notationTokens("abs({x})")).toEqual([
      { text: "abs(" },
      { placeholder: "x" },
      { text: ")" },
    ]);
    expect(notationTokens("break")).toEqual([{ text: "break" }]);
  });

  it("gives what a placeholder holds: a slot with its declared side, a parameter's argument, or nothing", () => {
    const left = v("a");
    const right = num(2);
    const sum = bin("+", left, right);
    // An operator's values bind at its own precedence.
    expect(placeholderValue(sum, "left")).toEqual({
      role: "expr",
      expr: left,
      side: "left",
      binds: PRECEDENCE.additive,
    });
    expect(placeholderValue(sum, "right")).toMatchObject({ expr: right, side: "right" });
    expect(placeholderValue(sum, "op")).toEqual({ role: "operator", text: "+" });
    const max = call("max", left, right);
    expect(placeholderValue(max, "b")).toEqual({ role: "expr", expr: right, binds: undefined });
    // A prefix operator's only slot stands on its right, as it declares.
    expect(placeholderValue(not(left), "operand")).toMatchObject({ side: "right" });
    // An item's list binds as an atom, as its slot declares; its position binds nowhere.
    const nth = ast.item(left, right);
    expect(placeholderValue(nth, "list")).toMatchObject({ binds: PRECEDENCE.atom });
    expect(placeholderValue(nth, "index")).toMatchObject({ binds: undefined });
    expect(placeholderValue(call("max", left), "b")).toBeUndefined();
    expect(placeholderValue(print(left), "args")).toEqual({ role: "exprs", items: [left] });
    // A loop's variable is a target, held as the expression it is.
    const loop = each("i", range(num(3)), []);
    expect(placeholderValue(loop, "var")).toMatchObject({ role: "expr", expr: { name: "i" } });
    expect(placeholderValue(each("i", range(num(3)), []), "body")).toBeUndefined();
  });
});

describe("notation", () => {
  it("writes a statement in its notation, a first assignment as every later one", () => {
    const first = assign("total", num(0));
    const again = assign("total", bin("+", v("total"), v("i")));
    expect(notationText(first, P)).toBe("total ← 0");
    expect(notationText(again, P)).toBe("total ← total + i");
    expect(
      [print(str("a"), v("total")), ret(), ret(v("x"))].map((block) => notationText(block, P)),
    ).toEqual(['print("a", total)', "return", "return x"]);
  });

  it("writes each operator as Python does, and names builtin arguments by parameter", () => {
    expect(exprText(bin("*", num(2, "2.50"), bin("/", v("a"), v("b"))), P)).toBe("2.50 * (a / b)");
    const ops = "+ - * / // % ** == != < <= > >= and or in".split(" ");
    expect(ops.map((op) => exprText(parseExpr(`a ${op} b`), P))).toEqual(
      ops.map((op) => `a ${op} b`),
    );
    expect(exprText(bool(false), P)).toBe("False");
    expect(exprText(neg(v("x")), P)).toBe("-x");
    expect(exprText(call("f", num(1), v("n")), P)).toBe("f(1, n)");
  });

  it("writes %, //, **, and in as Python writes them", () => {
    expect(exprText(parseExpr("i % 15"), P)).toBe("i % 15");
    expect(exprText(parseExpr("a // b"), P)).toBe("a // b");
    expect(exprText(parseExpr("2 ** 3"), P)).toBe("2 ** 3");
    expect(exprText(parseExpr("x in nums"), P)).toBe("x in nums");
  });

  it("writes a builtin as a call named as Python names it, with its module", () => {
    expect(exprText(parseExpr("abs(x)"), P)).toBe("abs(x)");
    expect(exprText(parseExpr("min(a, b)"), P)).toBe("min(a, b)");
    expect(exprText(parseExpr("str(n)"), P)).toBe("str(n)");
    expect(exprText(parseExpr("random.randint(1, 6)"), P)).toBe("random.randint(1, 6)");
  });

  it("parenthesizes operators among themselves exactly where the emitter would", () => {
    expect(exprText(parseExpr("(a + b) * c"), P)).toBe("(a + b) * c");
    expect(exprText(parseExpr("a + b * c"), P)).toBe("a + b * c");
    expect(exprText(parseExpr("a - (b - c)"), P)).toBe("a - (b - c)");
    expect(exprText(parseExpr("-(a + b)"), P)).toBe("-(a + b)");
    expect(exprText(parseExpr("a < b and b < c"), P)).toBe("a < b and b < c");
    // A prefix operator's operand stands on its right, as in the Python.
    expect(exprText(parseExpr("-(-x)"), P)).toBe("-(-x)");
    expect(exprText(parseExpr("not (not x)"), P)).toBe("not (not x)");
  });

  it("parenthesizes no call and no argument of one, and every operator as the emitter does", () => {
    expect(exprText(parseExpr("i % 15 == 0"), P)).toBe("i % 15 == 0");
    expect(exprText(parseExpr("(i + 1) % 3"), P)).toBe("(i + 1) % 3");
    expect(exprText(parseExpr("abs(i % 3)"), P)).toBe("abs(i % 3)");
    expect(exprText(parseExpr("min(a, abs(b))"), P)).toBe("min(a, abs(b))");
    expect(exprText(parseExpr("-x ** 2"), P)).toBe("-x ** 2");
    expect(exprText(parseExpr("(-x) ** 2"), P)).toBe("(-x) ** 2");
    expect(exprText(not(bin("<", v("a"), v("b"))), P)).toBe("not a < b");
    expect(exprText(parseExpr("not (a and b)"), P)).toBe("not (a and b)");
    expect(exprText(parseExpr("f(abs(x), y)"), P)).toBe("f(abs(x), y)");
    expect(exprText(parseExpr("str(n) + str(m)"), P)).toBe("str(n) + str(m)");
  });

  it("writes a list and an item as Python does, the list of an item as an atom", () => {
    expect(exprText(parseExpr("[]"), P)).toBe("[]");
    expect(exprText(parseExpr('[1, "a", [x]]'), P)).toBe('[1, "a", [x]]');
    expect(exprText(parseExpr("nums[i + 1]"), P)).toBe("nums[i + 1]");
    expect(exprText(parseExpr("nums[j] > nums[j + 1]"), P)).toBe("nums[j] > nums[j + 1]");
    expect(exprText(parseExpr("(a + b)[0]"), P)).toBe("(a + b)[0]");
    expect(exprText(parseExpr("(-xs)[0]"), P)).toBe("(-xs)[0]");
    expect(exprText(parseExpr("-xs[0]"), P)).toBe("-xs[0]");
    expect(exprText(parseExpr("len(nums) - 1"), P)).toBe("len(nums) - 1");
    expect(notationText(assignTo(item(v("nums"), v("i")), num(0)), P)).toBe("nums[i] ← 0");
  });

  it("a target is written as the expression it is, its empty slots as their hints", () => {
    const spans = notationSpans(assignTo(item(v("nums"), empty()), num(0)), P);
    expect(joinSpans(spans)).toBe("nums[value] ← 0");
    expect(spans.find((span) => span.text === "nums")).toMatchObject({ variable: true });
    expect(spans.filter((span) => span.hint)).toHaveLength(1);
  });

  it("marks variables, and an empty slot at any depth as its hint", () => {
    const slot = empty();
    const spans = exprSpans(bin("+", v("total"), slot), P);
    expect(spans).toEqual([
      { text: "total", variable: true },
      { text: " + " },
      { text: "value", hint: true },
    ]);
    const set = assign("total", bin("+", v("total"), slot));
    expect(notationSpans(set, P).map((span) => [span.text, span.slot])).toEqual([
      ["total", "target"],
      [" ← ", undefined],
      ["total", "value"],
      [" + ", "value"],
      ["value", "value"],
    ]);
    expect(holdsDraft(assign("total", empty()))).toBe(true);
    expect(holdsDraft(each("x", empty(), []))).toBe(true);
    expect(holdsDraft(each("i", range(num(3)), []))).toBe(false);
  });

  it("writes a draft as its text, a brace included, and a statement that holds one shows it", () => {
    const set = assign("total", ast.draft("total + {"));
    expect(notationText(set, P)).toBe("total ← total + {");
    expect(holdsDraft(set)).toBe(true);
    expect(notationText(print(num(1), ast.draft("x y")), P)).toBe("print(1, x y)");
    expect(conditionLines(if_(ast.draft("i <"), []), P).map(joinSpans)).toEqual(["i <"]);
  });

  it("writes a statement's empty slot as the slot's hint, a loop's empty variable as any other", () => {
    const loop = ast.eachTo(empty(), range(num(3)), []);
    expect(notationSpans(loop, P)).toEqual([
      { text: "for " },
      { text: "variable", hint: true, slot: "var" },
      { text: " in " },
      { text: "range(3)", slot: "values" },
    ]);
    expect(holdsDraft(loop)).toBe(true);
    // A print with no value draws nothing for its values (`editor.md`, Value line, Empty slots).
    expect(slotSpans(print(), "args", P)).toEqual([]);
    expect(notationText(print(), P)).toBe("print()");
  });

  it("writes a statement that holds a fitting method as the method, each span naming its part (blocks.md, Methods)", () => {
    const insert = ast.exprStmt(ast.method(v("nums"), "insert", empty(), num(7)));
    expect(notationSpans(insert, P)).toEqual([
      { text: "nums", variable: true, slot: "obj" },
      { text: ".insert(" },
      { text: "position", hint: true, slot: "position" },
      { text: ", " },
      { text: "7", slot: "value" },
      { text: ")" },
    ]);
    // An empty method, as the block menu inserts it, writes each part as its hint.
    const fresh = ast.exprStmt(ast.method(empty(), "insert", empty(), empty()));
    expect(joinSpans(templateWithHints("{obj}.insert({position}, {value})", fresh, P))).toBe(
      "list.insert(position, value)",
    );
    // A method whose arguments don't fit is written in the statement's own slot, which a click
    // opens. How its arguments are written waits on #464.
    const short = ast.exprStmt(ast.method(v("nums"), "insert", num(5)));
    expect(notationSpans(short, P).every((span) => span.slot === "expr")).toBe(true);
  });

  it("writes an argument of a call of the program's function as its parameter's name, any other slot of an expression as value", () => {
    const fn = { id: "fn0000000001", name: "double", params: ["x", "times"], body: [] };
    const withDouble = program([], { functions: [fn] });
    const twice = call("double", num(1), empty());
    expect(exprText(twice, withDouble)).toBe("double(1, times)");
    expect(exprSpans(twice, withDouble).at(-2)).toMatchObject({ text: "times", hint: true });
    // A name the program doesn't define, and a builtin, name no parameter.
    expect(exprText(twice, P)).toBe("double(1, value)");
    expect(exprText(call("abs", empty()), withDouble)).toBe("abs(value)");
    expect(exprText(bin("+", empty(), empty()), P)).toBe("value + value");
  });

  it("writes a variable as its value when the writing gives one", () => {
    const values: Record<string, string> = { i: "3" };
    expect(exprText(parseExpr("i % 15 == 0"), P, { variableText: (name) => values[name] })).toBe(
      "3 % 15 == 0",
    );
  });

  it("keeps the spaces a text holds, and leaves no space where a slot holds nothing", () => {
    expect(notationText(print(str("a  b"), str(" x ")), P)).toBe('print("a  b", " x ")');
    expect(exprText(bin("+", str("  "), v("s")), P)).toBe('"  " + s');
    expect(notationText(ret(), P)).toBe("return");
  });

  it("adds no capital to a block", () => {
    expect(notationText(print(v("i")), P)).toBe("print(i)");
    expect(notationText(ast.brk(), P)).toBe("break");
    expect(conditionLines(if_(bin("<", v("i"), v("n")), []), P).map(joinSpans)).toEqual(["i < n"]);
  });
});

describe("diamonds and a loop's check and take", () => {
  it("a diamond's text is its condition without ?, or its hint while it is empty", () => {
    const lines = (cond: Expr) => conditionLines(if_(cond, []), P).map(joinSpans);
    expect(lines(parseExpr("i % 15 == 0"))).toEqual(["i % 15 == 0"]);
    expect(lines(parseExpr("abs(x) < 3"))).toEqual(["abs(x) < 3"]);
    expect(lines(empty())).toEqual(["condition"]);
    expect(conditionLines(while_(empty(), []), P)).toMatchObject([[{ hint: true }]]);
    // Every span names the condition's slot.
    expect(conditionLines(if_(parseExpr("ok and n < 3"), []), P).flat()).toSatisfy(
      (spans: { slot?: string }[]) => spans.every((span) => span.slot === "cond"),
    );
  });

  it("writes each operand of and and or on its own line, the operator first (chart.md, Shapes, Diamonds)", () => {
    // The space after an operand stays at the end of its line, so the lines read on as one text.
    const lines = (code: string) =>
      conditionLines(if_(parseExpr(code), []), P).map((line) => joinSpans(line).trimEnd());
    expect(lines("year % 4 == 0 and year % 100 != 0 or year % 400 == 0")).toEqual([
      "year % 4 == 0",
      "and year % 100 != 0",
      "or year % 400 == 0",
    ]);
    // An operand that is itself `and` or `or` splits the same way, on either side.
    expect(lines("a or b and c")).toEqual(["a", "or b", "and c"]);
    // An operator inside parentheses or a call is no split point.
    expect(lines("(a or b) and c")).toEqual(["(a or b)", "and c"]);
    expect(lines("abs(a or b) < 3")).toEqual(["abs(a or b) < 3"]);
    expect(lines("not (a and b)")).toEqual(["not (a and b)"]);
    expect(lines("i < n")).toEqual(["i < n"]);
    expect(
      conditionLines(if_(parseExpr("a and b"), []), P)
        .map(joinSpans)
        .join(""),
    ).toBe("a and b");
    // An empty operand is its hint, on its own line.
    expect(lines("a").length).toBe(1);
    expect(
      conditionLines(if_(bin("and", v("a"), empty()), []), P).map((line) =>
        joinSpans(line).trimEnd(),
      ),
    ).toEqual(["a", "and value"]);
  });

  it("names on each line of a split condition the comparison that the line holds", () => {
    /** Each line's comparison, as the text of its expression. */
    const comparisons = (code: string) => {
      const cond = parseExpr(code);
      const texts = new Map([...allExprs(cond)].map((expr) => [expr.id, exprText(expr, P)]));
      return conditionLines(if_(cond, []), P).map((line) => {
        const ids = new Set(line.map((span) => span.comparison));
        expect(ids.size).toBe(1);
        const [id] = ids;
        return id === undefined ? undefined : texts.get(id);
      });
    };
    expect(comparisons("year % 4 == 0 and year % 100 != 0 or year % 400 == 0")).toEqual([
      "year % 4 == 0",
      "year % 100 != 0",
      "year % 400 == 0",
    ]);
    // No event reports the value of `found` or of `not (a < b)` as its own.
    expect(comparisons("found and not (a < b) or x in items")).toEqual([
      undefined,
      undefined,
      "x in items",
    ]);
    // A condition on one line is the diamond's own mark.
    expect(comparisons("i < n")).toEqual([undefined]);
    expect(comparisons("(a < b or c) and d < e")).toEqual([undefined, "d < e"]);
  });

  it("a loop over values' check and take carry the loop's own slots (blocks.md, Flow)", () => {
    const loop = each("i", range(num(1), bin("+", v("n"), num(1))), []);
    const check = loopPartSpans(loop, "check", P);
    // The check is drawn as every diamond's condition is, without `?`, its values on one line.
    expect(joinSpans(check)).toBe("next in range(1, n + 1)");
    // Clicking any part of the values opens the loop's editor on them (`chart.md`, Selection and keys).
    expect(check.filter((span) => span.slot === "values").map((span) => span.text)).toEqual([
      "range(1, ",
      "n",
      " + 1)",
    ]);
    expect(loopPartSpans(loop, "take", P)).toEqual([
      { text: "i", slot: "var", variable: true },
      { text: " ← next" },
    ]);
    expect(notationText(loop, P)).toBe("for i in range(1, n + 1)");
    expect(loopPartSpans(if_(v("ok"), []), "check", P)).toEqual([]);
  });

  it("an Input chart node's name is a variable", () => {
    expect(inputSpans("n", 15)).toEqual([
      { text: "Input " },
      { text: "n", variable: true },
      { text: " ← 15" },
    ]);
  });

  it("a variable shown with its value keeps the spaces of a text", () => {
    expect(assignmentText("s", '"a  b"')).toBe('s ← "a  b"');
    expect(joinSpans(inputSpans("s", "a  b"))).toBe('Input s ← "a  b"');
  });
});

describe("valueText", () => {
  it("writes True, False, None, and a text in quotes, inside containers too", () => {
    const made = createProgramWithInputs(
      { d: { a: [true, null, "x", { $float: 2 }], "$int:3": 1 } },
      [],
    );
    const runner = run(made.program, made.inputs, 1);
    const { frames, heap } = runner.state();
    const value = frames[0]?.vars.get("d");
    expect(value && valueText(value, heap)).toBe('{"a": [True, None, "x", 2.0], 3: 1}');
  });

  it("writes a text as the emitter writes a text literal, so it stays on one line", () => {
    expect(dataText("a\nb")).toBe('"a\\nb"');
    expect(dataText('say "hi"')).toBe('"say \\"hi\\""');
    expect(dataText({ "a\tb": ["c\\d"] })).toBe('{"a\\tb": ["c\\\\d"]}');
  });

  it("writes a list whole, every list inside it included", () => {
    expect(dataText([4, 9, 2, 7, 1, 8, 3])).toBe("[4, 9, 2, 7, 1, 8, 3]");
    expect(dataText([[0, 1, 0, 1, 0, 1, 0], [1]])).toBe("[[0, 1, 0, 1, 0, 1, 0], [1]]");
    expect(joinSpans(inputSpans("nums", [1, 2, 3, 4, 5, 6, 7]))).toBe(
      "Input nums ← [1, 2, 3, 4, 5, 6, 7]",
    );
  });

  it("writes a value of more than 300 characters as its first 300, `…`, and its closing mark", () => {
    const digits = Array.from({ length: 200 }, () => 7);
    expect(dataText(digits)).toBe(`[${"7, ".repeat(99)}7,…]`);
    expect(dataText([digits])).toBe(`[[${"7, ".repeat(99)}7…]`);
    expect(dataText("a".repeat(400))).toBe(`"${"a".repeat(299)}…"`);
    const whole = `[${"7, ".repeat(99)}7]`;
    expect(whole).toHaveLength(300);
    expect(dataText(Array.from({ length: 100 }, () => 7))).toBe(whole);
  });
});
