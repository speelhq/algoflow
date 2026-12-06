// The block menu's groups, order, disabled entries, search, and This program, which lists only
// functions a call can name.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { joinSpans } from "@/ui/chart/text";
import { menuGroups, searchMenu } from "./menu";

const { v, while_, program } = ast;
const MAIN = { parent: "main", slot: "main", index: 0 } as const;

describe("block menu", () => {
  it("groups follow the category order, each starting with its first blocks", () => {
    const groups = menuGroups(program([]), MAIN);
    expect(groups.map((group) => group.title)).toEqual(["Basic", "Control", "List", "Function"]);
    const ids = groups.map((group) => group.entries.map((entry) => entry.id));
    expect(ids[0]?.slice(0, 2)).toEqual(["assign", "print"]);
    expect(ids[1]?.slice(0, 4)).toEqual(["if", "each.count", "each.list", "while"]);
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

  it("the program's functions follow under This program as calls", () => {
    const p = program([], {
      functions: [{ id: "fn0000000001", name: "double", params: ["x"], body: [] }],
    });
    const groups = menuGroups(p, MAIN);
    const last = groups[groups.length - 1];
    expect(last?.title).toBe("This program");
    expect(last?.entries.map((entry) => [joinSpans(entry.label), entry.notation])).toEqual([
      ["double(x)", undefined],
    ]);
    // The parameter is the hint of its argument, gray (`blocks.md`, Notation, Drawing).
    expect(last?.entries[0]?.label).toContainEqual({ text: "x", hint: true });
    // The statement's slot holds the text that a choice of the call writes (`editor.md`, Block menu).
    const stmt = last?.entries[0]?.create();
    expect(stmt).toMatchObject({ type: "expr", expr: { type: "call", fn: "double", args: [] } });
    expect(last?.entries[0]?.caret).toBe("double(".length);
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
    expect(offered).toEqual(["call:double"]);
  });

  it("an entry reads as its label followed by the notation of the block it inserts, each empty slot as its hint", () => {
    const entries = menuGroups(program([]), MAIN).flatMap((group) => group.entries);
    const read = (id: string) => {
      const entry = entries.find((e) => e.id === id);
      return `${joinSpans(entry?.label ?? [])}  ${joinSpans(entry?.notation ?? [])}`;
    };
    const ids = ["assign", "print", "each.count", "each.list", "while", "break", "return"];
    expect(ids.map(read)).toEqual([
      "Assign  variable ← value",
      "Print  print(values)",
      "Count loop  for i in range()",
      "For each loop  for x in values",
      "While loop  condition",
      "Break  break",
      "Return  return value",
    ]);
  });

  it("lists the method statements under List from their declaration, each inserting a call statement", () => {
    const list = menuGroups(program([]), MAIN).find((group) => group.id === "list");
    expect(list?.entries.map((entry) => entry.id)).toEqual([
      "swap",
      "delete",
      "method:append",
      "method:insert",
      "method:sort",
    ]);
    const append = list?.entries.find((entry) => entry.id === "method:append");
    expect(joinSpans(append?.label ?? [])).toBe("Add to the end");
    // The statement's slot holds the text that a choice of append writes, the caret before it,
    // where the receiver goes (`editor.md`, Block menu).
    expect(append?.create()).toMatchObject({
      type: "expr",
      expr: { type: "draft", text: ".append()" },
    });
    expect(append?.caret).toBe(0);
    const insert = list?.entries.find((entry) => entry.id === "method:insert");
    expect(insert?.create()).toMatchObject({ expr: { text: ".insert()" } });
  });

  it("opens a count loop's values with the caret inside range(), as a choice of range puts it", () => {
    const entries = menuGroups(program([]), MAIN).flatMap((group) => group.entries);
    expect(entries.find((e) => e.id === "each.count")?.caret).toBe("range(".length);
    expect(entries.find((e) => e.id === "each.list")?.caret).toBe(0);
  });

  it("the search keeps the entries whose label or help contains the text", () => {
    const groups = menuGroups(program([]), MAIN);
    const found = searchMenu(groups, "LOOP");
    expect(found.flatMap((group) => group.entries.map((e) => e.id))).toEqual(
      expect.arrayContaining(["each.count", "each.list", "while", "break"]),
    );
    expect(found.flatMap((group) => group.entries.map((e) => e.id))).not.toContain("print");
    expect(searchMenu(groups, "  ")).toBe(groups);
    expect(searchMenu(groups, "zzz")).toEqual([]);
    // The template text is not searched: `#` is in no label or help.
    expect(searchMenu(groups, "#")).toEqual([]);
  });

  it("each created block is a fresh statement", () => {
    const entry = menuGroups(program([]), MAIN)[0]?.entries[0];
    const a = entry?.create();
    const b = entry?.create();
    expect(a?.id).not.toBe(b?.id);
  });
});
