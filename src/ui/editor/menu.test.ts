// The block menu's groups, order, disabled entries, search, and the program's functions under Your
// functions, which lists only functions a call can name.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { joinSpans } from "@/ui/chart/text";
import { menuGroups, searchMenu } from "./menu";

const { v, while_, program } = ast;
const MAIN = { parent: "main", slot: "main", index: 0 } as const;

describe("block menu", () => {
  it("groups follow the topics' order, each keeping its order, and an empty group is left out", () => {
    const groups = menuGroups(program([]), MAIN);
    expect(groups.map((group) => group.title)).toEqual([
      "Output",
      "Variables",
      "Conditions",
      "Loops",
      "Your functions",
    ]);
    expect(groups.map((group) => group.entries.map((entry) => entry.id))).toEqual([
      ["print"],
      ["assign", "swap"],
      ["if"],
      ["each.count", "each.list", "while", "break", "continue"],
      ["return"],
    ]);
  });

  it("only statement blocks that are not hidden are listed", () => {
    const ids = menuGroups(program([]), MAIN).flatMap((group) => group.entries.map((e) => e.id));
    expect(ids).not.toContain("expr");
    expect(ids).not.toContain("num");
    expect(ids).not.toContain("draft");
  });

  it("a block whose requires the place does not meet is disabled with the reason", () => {
    const loop = while_(v("c"), []);
    const p = program([loop]);
    const outside = menuGroups(p, MAIN).flatMap((group) => group.entries);
    expect(outside.find((e) => e.id === "break")?.disabled).toBe("only inside a loop");
    expect(outside.find((e) => e.id === "return")?.disabled).toBe("only inside a function");
    const inside = menuGroups(p, { parent: loop.id, slot: "body", index: 0 }).flatMap(
      (group) => group.entries,
    );
    expect(inside.find((e) => e.id === "break")?.disabled).toBeUndefined();
    expect(inside.find((e) => e.id === "continue")?.disabled).toBeUndefined();
  });

  it("the program's functions follow return under Your functions as calls", () => {
    const p = program([], {
      functions: [{ id: "fn0000000001", name: "double", params: ["x"], body: [] }],
    });
    const groups = menuGroups(p, MAIN);
    const last = groups[groups.length - 1];
    expect(last?.title).toBe("Your functions");
    expect(last?.entries.map((entry) => entry.id)).toEqual(["return", "call:double"]);
    const call = last?.entries[1];
    expect([joinSpans(call?.line ?? []), call?.label]).toEqual(["double(x)", undefined]);
    // The parameter is the hint of its argument, gray (`blocks.md`, Notation, Drawing).
    expect(call?.line).toContainEqual({ text: "x", hint: true });
    // The statement's slot holds the text that a choice of the call writes (`editor.md`, Block menu).
    const stmt = call?.create();
    expect(stmt).toMatchObject({ type: "expr", expr: { type: "call", fn: "double", args: [] } });
    expect(call?.caret).toBe("double(".length);
  });

  it("a function no call can name is not offered: a word of the language, a builtin's name", () => {
    const reserved = program([], {
      functions: [
        { id: "fn0000000001", name: "double", params: ["x"], body: [] },
        { id: "fn0000000002", name: "None", params: [], body: [] },
        { id: "fn0000000003", name: "abs", params: ["x"], body: [] },
      ],
    });
    const offered = menuGroups(reserved, MAIN)
      .at(-1)
      ?.entries.map((entry) => entry.id);
    expect(offered).toEqual(["return", "call:double"]);
  });

  it("an entry reads as the line of the block it inserts, each empty slot as its hint, beside its label", () => {
    const entries = menuGroups(program([]), MAIN).flatMap((group) => group.entries);
    const read = (id: string) => {
      const entry = entries.find((e) => e.id === id);
      return `${joinSpans(entry?.line ?? [])}  ${entry?.label ?? ""}`;
    };
    const ids = ["assign", "print", "each.count", "each.list", "while", "break", "return"];
    expect(ids.map(read)).toEqual([
      "variable ← value  Store a value in a variable",
      "print(values)  Print values to Output",
      "for i in range()  Repeat for each number in a range",
      "for x in values  Repeat for each item of a list",
      "while condition  Repeat while a condition is true",
      "break  Leave the loop",
      "return value  Return a value from the function",
    ]);
    // Each empty slot is a hint, which the row draws in a box (`editor.md`, Block menu).
    expect(entries.find((e) => e.id === "while")?.line).toContainEqual({
      text: "condition",
      hint: true,
      slot: "cond",
    });
  });

  it("opens a count loop's values with the caret inside range(), as a choice of range puts it", () => {
    const entries = menuGroups(program([]), MAIN).flatMap((group) => group.entries);
    expect(entries.find((e) => e.id === "each.count")?.caret).toBe("range(".length);
    expect(entries.find((e) => e.id === "each.list")?.caret).toBe(0);
  });

  it("the search keeps the entries whose line, label, or help contains the text", () => {
    const groups = menuGroups(program([]), MAIN);
    const found = (query: string) =>
      searchMenu(groups, query).flatMap((group) => group.entries.map((e) => e.id));
    // A keyword that the hints name, which is in no label or help (`editor.md`, Block menu).
    expect(found("if")).toEqual(["if"]);
    expect(found("brea")).toEqual(["break"]);
    expect(found("Continue")).toEqual(["continue"]);
    expect(found("store")).toEqual(["assign"]);
    expect(found("spaces")).toEqual(["print"]);
    expect(searchMenu(groups, "  ")).toBe(groups);
    expect(searchMenu(groups, "zzz")).toEqual([]);
    // The line is read as its row writes it, not as its template: `{` is in no row.
    expect(searchMenu(groups, "{")).toEqual([]);
  });

  it("each created block is a fresh statement", () => {
    const entry = menuGroups(program([]), MAIN)[0]?.entries[0];
    const a = entry?.create();
    const b = entry?.create();
    expect(a?.id).not.toBe(b?.id);
  });
});
