// The explanation line explains what the list highlights or the caret is in, its code marked
// (`pages.md`, Typefaces).
import { describe, expect, it } from "vitest";
import type { Kind } from "@/lang/types";
import { ast } from "@/blocks/testing";
import { joinSpans } from "@/ui/chart/text";
import { allEntries, exprLabel, createEntryExpr } from "./entries";
import type { TextLine } from "./caret";
import {
  explainEditor,
  explainLine,
  explainNoList,
  explainVariable,
  type ExplanationSpan,
} from "./explain";
import type { LineContext } from "./choices";

const { assign, num, bin, v, each, range, print, empty, program } = ast;

const ctx: LineContext = {
  variables: ["i", "total", "n"],
  kinds: new Map<string, Kind>([
    ["i", "number"],
    ["total", "number"],
    ["n", "number"],
  ]),
  functions: [],
  target: null,
  receiver: null,
};

/** A line holding `text`, the caret at its end. */
const textLine = (text: string): TextLine => ({ text, start: text.length, end: text.length });

const nameAndText = (explained: ReturnType<typeof explainLine>) =>
  explained && [joinSpans(explained.name), joinSpans(explained.spans)];

/** The texts of the spans that are code. */
const codeTexts = (spans: readonly ExplanationSpan[]) =>
  spans.filter((span) => span.code).map((span) => span.text);

const target = print(empty());
const p = program(
  [assign("total", num(0)), each("i", range(num(1), bin("+", v("n"), num(1))), [target])],
  { inputs: [{ name: "n", kind: "number" }] },
);

describe("explanation line", () => {
  it("an entry: its name and its help, ending with how to type it", () => {
    const remainder = allEntries().find((entry) => entry.id === "binop.mod");
    if (!remainder) throw new Error("no Remainder");
    const explained = explainLine(
      textLine("i"),
      ctx,
      { type: "entry", entry: remainder },
      p,
      target.id,
    );
    expect(explained && joinSpans(explained.name)).toBe("Remainder");
    expect(explained?.spans.at(-2)).toEqual({ text: "%", code: true });
    expect(explained?.name.some((span) => span.code)).toBe(false);
    expect(nameAndText(explained)?.[1]).toMatch(/is 1\. Type %\.$/);
    const text = allEntries().find((entry) => entry.id === "str");
    if (!text) throw new Error("no Text");
    const plain = explainLine(textLine(""), ctx, { type: "entry", entry: text }, p, target.id);
    expect(nameAndText(plain)?.[1]).toBe("A piece of text, typed between quotes.");
  });

  it("a loop's variable first gets a value in the loop around the statement, not an earlier one", () => {
    const read = print(v("i"));
    const p2 = program([each("i", range(num(3)), []), each("i", range(num(5), num(8)), [read])]);
    expect(joinSpans(explainVariable(p2, read.id, "i"))).toBe(
      "A number variable. It first gets a value in: for i in range(5, 8).",
    );
  });

  it("a loop's variable has the kind of its own loop's values, not of an earlier loop's", () => {
    const read = print(v("x"));
    const p2 = program([each("x", ast.list(), []), each("x", ast.str("abc"), [read])]);
    expect(joinSpans(explainVariable(p2, read.id, "x"))).toBe(
      'A text variable. It first gets a value in: for x in "abc".',
    );
  });

  it("a variable assigned after the statement still has its kind", () => {
    const first = assign("total", num(0));
    const p2 = program([first, assign("count", num(5))]);
    expect(joinSpans(explainVariable(p2, first.id, "count"))).toBe(
      "A number variable. It first gets a value in: count ← 5.",
    );
  });

  it("a variable: its kind and where it first gets a value; an input; a new name", () => {
    const variable = explainVariable(p, target.id, "i");
    expect(joinSpans(variable)).toBe(
      "A number variable. It first gets a value in: for i in range(1, n + 1).",
    );
    // The statement is code, and the kind is a word.
    expect(codeTexts(variable)).toEqual(["for i in range(1, n + 1)"]);
    expect(joinSpans(explainVariable(p, target.id, "total"))).toBe(
      "A number variable. It first gets a value in: total ← 0.",
    );
    const input = explainVariable(p, target.id, "n");
    expect(joinSpans(input)).toBe("A number input of the problem.");
    expect(codeTexts(input)).toEqual([]);
    const fresh = explainVariable(p, target.id, "found");
    expect(joinSpans(fresh)).toBe(
      "Choosing it makes a new variable found, which gets its value here.",
    );
    expect(codeTexts(fresh)).toEqual(["found"]);
    const named = explainLine(textLine("i"), ctx, { type: "variable", name: "i" }, p, target.id);
    expect(named?.name).toEqual([{ text: "i", variable: true, code: true }]);
  });

  it("inside an operation's slot: its name and its template with that slot underlined", () => {
    const explained = explainLine(textLine("total + "), ctx, undefined, p, target.id);
    expect(nameAndText(explained)).toEqual(["Add", "total + value"]);
    // The empty slot is its hint, gray, and the caret's slot is underlined.
    expect(explained?.spans.at(-1)).toEqual({
      text: "value",
      hint: true,
      underline: true,
      code: true,
    });
    // The operation's name is words, and its notation is code.
    expect(explained?.name.some((span) => span.code)).toBe(false);
    expect(explained?.spans.every((span) => span.code)).toBe(true);
    // A slot's value is parenthesized as the chart parenthesizes it.
    expect(nameAndText(explainLine(textLine("(i+n)//"), ctx, undefined, p, target.id))).toEqual([
      "Whole-number quotient",
      "(i + n) // value",
    ]);
  });

  it("inside a method's argument: the parameter's name as the hint, as the method's line writes it", () => {
    const lists: LineContext = { ...ctx, variables: ["nums"], kinds: new Map([["nums", "list"]]) };
    const explained = explainLine(textLine("nums.insert(0, "), lists, undefined, p, target.id);
    expect(nameAndText(explained)).toEqual(["Add an item at a position", "nums.insert(0, value)"]);
    const first = explainLine(textLine("nums.insert("), lists, undefined, p, target.id);
    expect(first?.spans.filter((span) => span.hint)).toEqual([
      { text: "position", hint: true, underline: true, code: true },
    ]);
  });

  it("an operation is named by the entry offered after the kind of its first slot's value", () => {
    const lists: LineContext = { ...ctx, variables: ["nums"], kinds: new Map([["nums", "list"]]) };
    const explainWithLists = (text: string) =>
      explainLine(textLine(text), lists, undefined, p, target.id);
    expect(nameAndText(explainWithLists("nums+"))).toEqual([
      "Join with another list",
      "nums + value",
    ]);
    // A list with items is named by its block; `Empty list` names one with none.
    expect(nameAndText(explainWithLists("[1,"))?.[0]).toBe("List");
    const blank = allEntries().find((entry) => entry.id === "list.empty");
    if (!blank) throw new Error("no Empty list");
    const [one, two] = [createEntryExpr(blank), createEntryExpr(blank)];
    expect(exprLabel(one, lists.kinds)).toBe("Empty list");
    const explained = explainLine(textLine(""), ctx, { type: "entry", entry: blank }, p, target.id);
    expect(explained && codeTexts(explained.spans)).toEqual(["[]"]);
    // Each made list has its own items, none shared with the block definition.
    expect(Reflect.get(one, "items")).not.toBe(Reflect.get(two, "items"));
  });

  it("a function of the program: its call, each argument its parameter's hint", () => {
    const fn = { name: "double", params: ["x", "times"] };
    const explained = explainLine(textLine(""), ctx, { type: "function", fn }, p, target.id);
    expect(explained?.name).toEqual([
      { text: "double(", code: true },
      { text: "x", hint: true, code: true },
      { text: ", ", code: true },
      { text: "times", hint: true, code: true },
      { text: ")", code: true },
    ]);
  });

  it("a word that matches nothing: the closest name, or that nothing is like it", () => {
    const typo = explainLine(textLine("totl"), ctx, undefined, p, target.id);
    expect(nameAndText(typo)).toEqual(["totl", "Did you mean total?"]);
    // The word typed and the closest name are code.
    expect(typo && [...codeTexts(typo.name), ...codeTexts(typo.spans)]).toEqual(["totl", "total"]);
    // An entry's label is words.
    const label = explainLine(textLine("Trux"), ctx, undefined, p, target.id);
    expect(label && joinSpans(label.spans)).toBe("Did you mean True?");
    expect(label && codeTexts(label.spans)).toEqual([]);
    expect(nameAndText(explainLine(textLine("zzz"), ctx, undefined, p, target.id))?.[1]).toBe(
      "Nothing has this name. Check the spelling, or choose from the list.",
    );
  });

  it("nothing where no row is highlighted and no operation holds the caret, which leaves the block's help", () => {
    expect(explainLine(textLine("n "), ctx, undefined, p, target.id)).toBeUndefined();
  });
});

describe("the explanation line on the editor itself (editor.md, Explanation line)", () => {
  it("names Enter and Esc as the ways to close the editor, and how to remove the block", () => {
    const { name, spans } = explainEditor();
    expect(name).toEqual([]);
    expect(codeTexts(spans)).toEqual(["Enter", "Esc", "Enter", "Delete"]);
    expect(spans.map((span) => span.text).join("")).toContain("click Delete (the trash icon)");
  });
});

describe("a receiver's list with no row (editor.md, Value list, Receivers)", () => {
  it("says to store a list in a variable first, its example code with the variable drawn as one", () => {
    const spans = explainNoList();
    expect(joinSpans(spans)).toBe(
      "No variable holds a list here yet. Store a list in one first, such as evens ← [].",
    );
    expect(codeTexts(spans)).toEqual(["evens", " ← []"]);
    expect(spans).toContainEqual({ text: "evens", variable: true, code: true });
  });
});
