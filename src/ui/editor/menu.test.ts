// The block menu's groups, order, disabled entries, search, and the program's functions under Your
// functions, which lists only functions a call can name.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import type { Place } from "@/lang/types";
import { joinSpans } from "@/ui/chart/text";
import { menuGroups, menuHighlight, menuKey, searchMenu, type MenuState } from "./menu";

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
      "Lists",
      "Your functions",
    ]);
    expect(groups.map((group) => group.entries.map((entry) => entry.id))).toEqual([
      ["print"],
      ["assign", "swap"],
      ["if"],
      ["each.count", "each.list", "while", "break", "continue"],
      ["method:append", "method:insert"],
      ["return"],
    ]);
  });

  it("lists only the block definitions that declare a category", () => {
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

  it("lists a method statement as the method's line, and inserts an expr statement that wraps it (blocks.md, Methods)", () => {
    const lists = menuGroups(program([]), MAIN).find((group) => group.id === "lists")?.entries;
    expect(lists?.map((entry) => `${joinSpans(entry.line)}  ${entry.label ?? ""}`)).toEqual([
      "list.append(value)  Add an item at the end",
      "list.insert(position, value)  Add an item at a position",
    ]);
    const insert = lists?.[1];
    expect(insert?.line).toContainEqual({ text: "list", hint: true, slot: "obj" });
    expect(insert?.create()).toMatchObject({
      type: "expr",
      expr: { type: "method", name: "insert", obj: { type: "draft", text: "" } },
    });
    // The editor opens on its list, which holds no text (`editor.md`, Block editor).
    expect(insert?.caret).toBe(0);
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

describe("the block menu's highlight (editor.md, Block menu)", () => {
  const loop = while_(v("c"), []);
  const p = program([loop]);
  const INSIDE = { parent: loop.id, slot: "body", index: 0 } as const;
  const shown = (query: string, place: Place = MAIN) =>
    searchMenu(menuGroups(p, place), query).flatMap((group) => group.entries);
  const press = (key: string, mods: { ctrlKey?: boolean; metaKey?: boolean } = {}) => ({
    key,
    ctrlKey: mods.ctrlKey ?? false,
    metaKey: mods.metaKey ?? false,
  });
  const idAt = (entries: ReturnType<typeof shown>, index: number | null) =>
    index === null ? null : (entries[index]?.id ?? null);

  it("highlights nothing until a word is typed, then the first entry that isn't disabled", () => {
    const all = shown("");
    expect(menuHighlight({ query: "", moved: null }, all)).toBeNull();
    const typed = { query: "brea", moved: null };
    expect(idAt(shown("brea", INSIDE), menuHighlight(typed, shown("brea", INSIDE)))).toBe("break");
    // Outside a loop the one match is disabled, so nothing is highlighted.
    expect(menuHighlight(typed, shown("brea"))).toBeNull();
  });

  it("↑ and ↓ move over every entry, a disabled one included, and wrap round", () => {
    const all = shown("");
    const start: MenuState = { query: "", moved: null };
    const down = menuKey(start, press("ArrowDown"), all);
    expect([down.taken, idAt(all, down.state.moved)]).toEqual([true, "print"]);
    const up = menuKey(start, press("ArrowUp"), all);
    // `return` is disabled in `main`, and the highlight stops on it.
    expect(idAt(all, up.state.moved)).toBe("return");
    expect(idAt(all, menuKey(up.state, press("ArrowDown"), all).state.moved)).toBe("print");
    const breakAt = all.findIndex((entry) => entry.id === "break");
    const onBreak = menuKey({ query: "", moved: breakAt - 1 }, press("ArrowDown"), all);
    expect(idAt(all, onBreak.state.moved)).toBe("break");
  });

  it("Enter chooses the highlighted entry, and nothing on a disabled one", () => {
    const typed = shown("whi");
    const chosen = menuKey({ query: "whi", moved: null }, press("Enter"), typed);
    expect([chosen.taken, chosen.chosen?.id]).toEqual([true, "while"]);
    const all = shown("");
    const breakAt = all.findIndex((entry) => entry.id === "break");
    const refused = menuKey({ query: "", moved: breakAt }, press("Enter"), all);
    expect([refused.taken, refused.chosen]).toEqual([true, undefined]);
    // With nothing highlighted, Enter is the search field's.
    expect(menuKey({ query: "", moved: null }, press("Enter"), all).taken).toBe(false);
  });

  it("leaves a key with Ctrl or Cmd, and any other key, to the search field", () => {
    const all = shown("");
    const start: MenuState = { query: "", moved: null };
    expect(menuKey(start, press("ArrowDown", { ctrlKey: true }), all).taken).toBe(false);
    expect(menuKey(start, press("Enter", { metaKey: true }), all).taken).toBe(false);
    expect(menuKey(start, press("a"), all).taken).toBe(false);
    expect(menuKey(start, press("ArrowDown"), []).taken).toBe(false);
  });
});
