// The field that takes the keyboard and how it opens; each change of the text writes the value
// it parses as, or a draft; the keys a value line acts on.
import { describe, expect, it } from "vitest";
import type { Kind, Stmt } from "@/lang/types";
import { ast } from "@/blocks/testing";
import { getLinesBlock } from "@/blocks/registry";
import { allEntries } from "./entries";
import { lineFields, startField, type Field } from "./fields";
import type { LineContext, Row } from "./choices";
import {
  changeText,
  enterField,
  followStatement,
  openSession,
  pickRow,
  selectText,
  shownHighlight,
  stepHighlight,
  valueKey,
  NO_FIELD,
  type Session,
} from "./session";

const { assign, assignTo, print, num, str, bin, v, empty, draft, item, exprStmt, method } = ast;

/** A session followed onto `stmt` as an undo leaves it, with the fields of the lines it shows. */
const followOnto = (session: Session, stmt: Stmt) => {
  const block = getLinesBlock(stmt);
  return followStatement(session, block, lineFields(block));
};

const value: Field = { slot: "value", role: "expr" };
const target: Field = { slot: "target", role: "target" };
const args: Field = { slot: "args", role: "exprs" };

const ctx: LineContext = {
  variables: ["x", "total", "nums"],
  kinds: new Map<string, Kind>([
    ["x", "number"],
    ["nums", "list"],
  ]),
  functions: [],
  target: null,
  receiver: null,
};

const targetCtx: LineContext = { ...ctx, target: { asked: [], names: ["x"], binds: true } };

/** The field's text changes to `text`, the caret at its end. */
const typeText = (session: Session, text: string, composing = false) =>
  changeText(session, { text, start: text.length, end: text.length }, composing);

const key = (name: string, shiftKey = false) => ({
  key: name,
  shiftKey,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
});

/** Lines with a field before and after the focused one. */
const movesEitherWay = () => true;
/** A value list with no row and no `Show all`. */
const NO_LIST = { rows: [], offersAll: false };

const entry = (label: string): Row => {
  const found = allEntries().find((each) => each.label === label);
  if (!found) throw new Error(label);
  return { type: "entry", entry: found };
};

describe("opening a field (editor.md, Block editor; Value line, Selected text)", () => {
  it("the slot clicked takes the keyboard, else the first field that holds a draft", () => {
    const stmt = assign("total", draft("x +"));
    const fields = lineFields(stmt);
    expect(fields).toEqual([target, value]);
    expect(startField(stmt, fields, null, false)).toEqual(fields[1]);
    expect(startField(stmt, fields, "target", false)).toEqual(fields[0]);
    const settled = assign("total", num(1));
    expect(startField(settled, lineFields(settled), null, false)).toBeNull();
  });

  it("a value opens selected, a draft with the caret at its end, and an inserted block at the caret given", () => {
    expect(openSession(assign("x", bin("+", v("x"), num(1))), value, null).line).toEqual({
      text: "x + 1",
      start: 0,
      end: 5,
    });
    expect(openSession(assign("x", draft("x +")), value, null).line).toEqual({
      text: "x +",
      start: 3,
      end: 3,
    });
    expect(openSession(assign("x", empty()), value, 0).line).toEqual({
      text: "",
      start: 0,
      end: 0,
    });
  });

  it("Tab opens a field as the editor does, and a click keeps the selection it made", () => {
    const stmt = assign("x", num(10));
    expect(enterField(stmt, value, "tab").line).toEqual({ text: "10", start: 0, end: 2 });
    expect(enterField(stmt, value, { start: 1, end: 1 }).line).toEqual({
      text: "10",
      start: 1,
      end: 1,
    });
    expect(enterField(stmt, null, "tab")).toMatchObject({ focus: null, line: null });
  });
});

describe("changing the text (editor.md, Value line)", () => {
  const openEmptyField = () => openSession(assign("total", empty()), value, 0);

  it("writes the value the text parses as, and keeps the text as typed", () => {
    const changed = typeText(openEmptyField(), "x+1");
    expect(changed.edits).toHaveLength(1);
    expect(changed.edits[0]?.field).toEqual(value);
    expect(changed.edits[0]?.value).toMatchObject({ type: "binop", op: "+" });
    expect(changed.session.line?.text).toBe("x+1");
  });

  it("writes text that doesn't parse as a draft, spaces included, and no text as an empty slot", () => {
    expect(typeText(openEmptyField(), "x + ").edits[0]?.value).toMatchObject({
      type: "draft",
      text: "x + ",
    });
    const cleared = typeText(typeText(openEmptyField(), "x").session, "");
    expect(cleared.edits[0]?.value).toMatchObject({ type: "draft", text: "" });
  });

  it("takes an optional slot's value out when its field has no text, and opens it with none", () => {
    const optional: Field = { slot: "value", role: "expr", optional: true };
    const open = openSession(ast.ret(num(1)), optional, null);
    const cleared = typeText(open, "");
    expect(cleared.edits).toEqual([{ field: optional, value: null }]);
    expect(typeText(cleared.session, "").edits).toEqual([]);
    const none = openSession(ast.ret(), optional, null);
    expect(none).toMatchObject({ focus: optional, line: { text: "", start: 0, end: 0 } });
    expect(typeText(none, "x").edits[0]?.value).toMatchObject({ type: "var", name: "x" });
    // An undo that takes the value out keeps the field, which then has no text.
    expect(followOnto(open, ast.ret()).line).toEqual({ text: "", start: 0, end: 0 });
  });

  it("writes nothing when the text writes the value it already holds", () => {
    const first = typeText(openEmptyField(), "x+1");
    expect(typeText(first.session, "x + 1").edits).toEqual([]);
  });

  it("writes nothing while an input method composes, and the text once it ends", () => {
    const composing = typeText(openEmptyField(), "x", true);
    expect(composing.edits).toEqual([]);
    expect(composing.session.line?.text).toBe("x");
    expect(typeText(composing.session, "x").edits).toHaveLength(1);
  });

  it("keeps in a target's line only a target, else the text as a draft", () => {
    const open = openSession(assign("total", num(0)), target, null);
    expect(typeText(open, "nums[0]").edits[0]?.value).toMatchObject({ type: "index" });
    expect(typeText(open, "x + 1").edits[0]?.value).toMatchObject({
      type: "draft",
      text: "x + 1",
    });
  });

  it("a value changed elsewhere reopens the line on it, and a selection is the field's", () => {
    const stmt = assign("total", num(1));
    const open = openSession(stmt, value, null);
    expect(followOnto(open, stmt)).toBe(open);
    const undone = followOnto(open, assign("total", num(25)));
    expect(undone.line).toEqual({ text: "25", start: 2, end: 2 });
    expect(selectText(open, 1, 1).line).toEqual({ text: "1", start: 1, end: 1 });
  });

  it("leaves every field when an undo shows lines without the focused field", () => {
    // An undo can take out the method whose lines the editor shows (`editor.md`, Block editor).
    const insert = exprStmt(method(v("nums"), "insert", num(0), num(5)));
    const position: Field = { slot: "position", role: "expr" };
    const open = openSession(getLinesBlock(insert), position, null);
    expect(followOnto(open, exprStmt(draft("nums.insert(0, 5")))).toEqual(NO_FIELD);
    // A field of the same name that reads its text otherwise is no longer the focused one.
    const optional: Field = { ...position, optional: true };
    expect(followStatement(open, getLinesBlock(insert), [optional, value])).toEqual(NO_FIELD);
  });
});

describe("the keys a value line acts on (editor.md, Value list; Block editor)", () => {
  it("Enter chooses the highlighted row, else closes; Tab is the editor's", () => {
    const open = openSession(assign("total", num(0)), value, null);
    expect(valueKey(open, key("Enter"), NO_LIST, ctx, movesEitherWay).after).toBe("close");
    // Ctrl/Cmd+Enter is the page's play button.
    const play = { ...key("Enter"), ctrlKey: true };
    expect(valueKey(open, play, NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    expect(
      valueKey(open, { ...play, ctrlKey: false, metaKey: true }, NO_LIST, ctx, movesEitherWay)
        .taken,
    ).toBe(false);
    expect(valueKey(open, key("a"), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    // The editor moves Tab and Shift+Tab round its controls (`focus.ts`).
    expect(valueKey(open, key("Tab"), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    expect(valueKey(open, key("Tab", true), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
  });

  it("← at the start and → at the end, with no text selected, move to the field beside", () => {
    const openAt = (start: number, end = start) =>
      selectText(openSession(assign("total", num(10)), value, null), start, end);
    expect(valueKey(openAt(0), key("ArrowLeft"), NO_LIST, ctx, movesEitherWay).after).toEqual({
      go: -1,
      entry: "end",
    });
    expect(valueKey(openAt(2), key("ArrowRight"), NO_LIST, ctx, movesEitherWay).after).toEqual({
      go: 1,
      entry: "start",
    });
    // Inside the text, over a selection, or with Shift, they move the caret as in a text field.
    expect(valueKey(openAt(1), key("ArrowLeft"), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    expect(valueKey(openAt(1), key("ArrowRight"), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    expect(valueKey(openAt(0, 2), key("ArrowRight"), NO_LIST, ctx, movesEitherWay).taken).toBe(
      false,
    );
    expect(valueKey(openAt(0, 2), key("ArrowLeft"), NO_LIST, ctx, movesEitherWay).taken).toBe(
      false,
    );
    expect(valueKey(openAt(0), key("ArrowLeft", true), NO_LIST, ctx, movesEitherWay).taken).toBe(
      false,
    );
    expect(
      valueKey(openAt(0), { ...key("ArrowLeft"), altKey: true }, NO_LIST, ctx, movesEitherWay)
        .taken,
    ).toBe(false);
    expect(
      valueKey(openAt(2), { ...key("ArrowRight"), metaKey: true }, NO_LIST, ctx, movesEitherWay)
        .taken,
    ).toBe(false);
    // At the start of the first field and the end of the last, they do nothing.
    expect(valueKey(openAt(0), key("ArrowLeft"), NO_LIST, ctx, () => false).taken).toBe(false);
    expect(valueKey(openAt(2), key("ArrowRight"), NO_LIST, ctx, () => false).taken).toBe(false);
  });

  it("a field entered by ← opens with the caret at its end, and by → at its start", () => {
    const stmt = assign("x", num(10));
    expect(enterField(stmt, value, "end").line).toEqual({ text: "10", start: 2, end: 2 });
    expect(enterField(stmt, value, "start").line).toEqual({ text: "10", start: 0, end: 0 });
  });

  it("the first match of a word is highlighted, and ↓ and ↑ wrap round the list", () => {
    const word = typeText(openSession(assign("total", empty()), value, 0), "to").session;
    expect(shownHighlight(word, 3)).toBe(0);
    expect(shownHighlight(openSession(assign("total", empty()), value, 0), 3)).toBeNull();
    const down = stepHighlight(word, 3, 2, 1);
    expect(down.highlight).toBe(0);
    expect(stepHighlight(word, 3, 0, -1).highlight).toBe(2);
    expect(valueKey(word, key("ArrowUp"), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
  });

  it("`Show all` is the last row: ↓ and ↑ reach it, and Enter chooses it", () => {
    const open = openSession(assign("total", empty()), value, 0);
    const list = { rows: [entry("Add"), entry("Not")], offersAll: true };
    const down = (session: Session) =>
      valueKey(session, key("ArrowDown"), list, ctx, movesEitherWay);
    const last = down(down(down(open).session).session).session;
    expect(last.highlight).toBe(2);
    expect(valueKey(open, key("ArrowUp"), list, ctx, movesEitherWay).session.highlight).toBe(2);
    const chosen = valueKey(last, key("Enter"), list, ctx, movesEitherWay);
    expect(chosen.session).toMatchObject({ all: true, highlight: null });
    expect(chosen.after).toBeUndefined();
  });

  it("a row chosen writes its text at the caret", () => {
    const open = typeText(openSession(assign("total", empty()), value, 0), "x ").session;
    const picked = pickRow(open, entry("Add"), ctx);
    expect(picked.session.line).toEqual({ text: "x + ", start: 4, end: 4 });
    expect(picked.edits[0]?.value).toMatchObject({ type: "draft", text: "x + " });
    expect(picked.after).toBeUndefined();
  });

  it("in a target's line, a choice that leaves a target moves on; one that leaves no target stays", () => {
    const open = openSession(assignTo(item(v("nums"), num(0)), num(1)), target, null);
    const name = changeText(open, { text: "", start: 0, end: 0 }, false).session;
    expect(pickRow(name, { type: "variable", name: "x" }, targetCtx).after).toEqual({
      go: 1,
      entry: "tab",
    });
    const list = typeText(open, "nums ").session;
    expect(pickRow(list, entry("Item at a position"), targetCtx).after).toBeUndefined();
  });

  it("in a receiver's line, a choice of a variable moves on; a choice of an entry stays", () => {
    const obj: Field = { slot: "obj", role: "expr" };
    const insert = ast.exprStmt(ast.method(empty(), "insert", empty(), empty()));
    const receiverCtx: LineContext = { ...ctx, receiver: "list" };
    const open = openSession(insert, obj, 0);
    const chosen = pickRow(open, { type: "variable", name: "nums" }, receiverCtx);
    expect(chosen.edits[0]?.value).toMatchObject({ type: "var", name: "nums" });
    expect(chosen.after).toEqual({ go: 1, entry: "tab" });
    const list = typeText(open, "nums ").session;
    expect(pickRow(list, entry("Item at a position"), receiverCtx).after).toBeUndefined();
    // In a line that is no receiver's, a variable stays.
    expect(pickRow(open, { type: "variable", name: "nums" }, ctx).after).toBeUndefined();
  });

  it("`,` is typed as any other character, in a list of values as in any value", () => {
    const open = typeText(openSession(print(num(1)), args, null), "x").session;
    expect(valueKey(open, key(","), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
    const single = openSession(assign("total", num(0)), value, null);
    expect(valueKey(single, key(","), NO_LIST, ctx, movesEitherWay).taken).toBe(false);
  });
});

describe("a list of values (editor.md, Block editor; language.md, Expressions, Drafts)", () => {
  it("is one field whose text holds the values separated by commas", () => {
    const open = openSession(print(num(1), str("a")), args, null);
    expect(open.line).toEqual({ text: '1, "a"', start: 0, end: 6 });
    expect(openSession(print(), args, 0).line).toEqual({ text: "", start: 0, end: 0 });
    // A draft, the list's only item, opens with the caret at the end of its text.
    expect(openSession(print(draft("1, x y")), args, null).line).toEqual({
      text: "1, x y",
      start: 6,
      end: 6,
    });
  });

  it("writes the values the text parses as, no item for no text, and one draft otherwise", () => {
    const open = openSession(print(), args, 0);
    expect(typeText(open, "x, 1+2").edits[0]).toMatchObject({
      field: args,
      value: [
        { type: "var", name: "x" },
        { type: "binop", op: "+" },
      ],
    });
    expect(typeText(typeText(open, "x").session, "").edits[0]?.value).toEqual([]);
    expect(typeText(open, "x, y z").edits[0]?.value).toMatchObject([
      { type: "draft", text: "x, y z" },
    ]);
  });

  it("removes and adds a value by its text", () => {
    const open = openSession(print(num(1), num(2)), args, null);
    const removed = typeText(open, "1");
    expect(removed.edits[0]?.value).toMatchObject([{ type: "num", value: 1 }]);
    const added = typeText(removed.session, "1, 3");
    expect(added.edits[0]?.value).toMatchObject([
      { type: "num", value: 1 },
      { type: "num", value: 3 },
    ]);
    // The text as typed stays while the list is the same.
    expect(typeText(added.session, "1,3").edits).toEqual([]);
  });

  it("a value changed elsewhere reopens the line on the list's text", () => {
    const open = openSession(print(num(1)), args, null);
    const undone = followOnto(open, print());
    expect(undone).toMatchObject({ focus: args, line: { text: "", start: 0, end: 0 } });
  });
});
