// The editor's lines are a label and a notation each, as the block definition declares them; a
// field of the lines is named by the block's label and the slot's name, and a for's variable, which
// the application names, is drawn as text.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { getBlockDef, getLinesBlock } from "@/blocks/registry";
import type { Block, Stmt } from "@/lang/types";
import {
  editedLines,
  fieldBeside,
  fieldHint,
  fieldLabel,
  fieldText,
  lineFields,
  oneLine,
  startField,
  targetSlot,
  parseFieldText,
  parseFieldValue,
  findFieldValue,
} from "./fields";

const { assign, assignTo, print, each, range, num, v, exprStmt, ret, bin, draft } = ast;

describe("fieldLabel", () => {
  it("names a field by the block's label and the slot's name", () => {
    const set = assign("total", num(1));
    const field = (slot: string) => ({ slot, role: "expr" as const });
    const named = (stmt: Stmt, slot: string) => fieldLabel(stmt, getLinesBlock(stmt), field(slot));
    expect(named(set, "value")).toBe("Store a value in a variable, value");
    expect(named(print(v("total")), "args")).toBe("Print values to Output, values");
    expect(named(each("i", range(num(3)), []), "values")).toBe("Repeat for each value, values");
    // A statement that wraps an expression shows that expression's label (`blocks.md`, Methods).
    expect(named(exprStmt(ast.call("greet", v("a"))), "expr")).toBe("Call function, call");
    const insert = exprStmt(ast.method(v("nums"), "insert", num(0), v("x")));
    expect(named(insert, "obj")).toBe("Add an item at a position, list");
    expect(named(insert, "position")).toBe("Add an item at a position, position");
    // An editor that opened on the statement's own line keeps its field.
    expect(fieldLabel(insert, insert, field("expr"))).toBe("Add an item at a position, call");
    // A statement that wraps no call, as while its field holds a draft, shows its own label.
    expect(named(exprStmt(draft("greet(")), "expr")).toBe("Call, call");
  });
});

describe("the lines the editor shows (blocks.md, Editor lines)", () => {
  /** Each line as its tokens, a slot drawn as its value marked with `=`. */
  const readLines = (block: Block) =>
    editedLines(block).map(({ tokens }) =>
      tokens.map(({ token, drawn }) =>
        "text" in token ? token.text : `${drawn ? "=" : ""}{${token.placeholder}}`,
      ),
    );

  it("are a loop's one line, its variable drawn as text and its values one field", () => {
    const loop = each("i", range(num(1), v("n")), []);
    expect(readLines(loop)).toEqual([["for ", "={var}", " in ", "{values}"]]);
    expect(lineFields(loop)).toEqual([{ slot: "values", role: "expr" }]);
  });

  it("gives the field beside one in reading order, and none past either end", () => {
    const fields = lineFields(assign("total", bin("+", v("total"), num(1))));
    const [first, last] = fields;
    expect(fieldBeside(fields, first!, 1)).toEqual(last);
    expect(fieldBeside(fields, last!, -1)).toEqual(first);
    expect(fieldBeside(fields, last!, 1)).toBeUndefined();
    expect(fieldBeside(fields, first!, -1)).toBeUndefined();
  });

  it("draws a return's value field whether the return holds a value or not", () => {
    const field = { slot: "value", role: "expr", optional: true } as const;
    expect(lineFields(ret())).toEqual([field]);
    expect(lineFields(ret(num(1)))).toEqual([field]);
    expect(findFieldValue(ret(), field)).toBeUndefined();
    expect(fieldText(null)).toBe("");
  });

  it("are a method's line when a statement wraps one, its receiver and each parameter a field", () => {
    const list = ast.empty();
    const position = num(0);
    const value = ast.empty();
    const method = ast.method(list, "insert", position, value);
    const block = getLinesBlock(exprStmt(method));
    expect(block).toBe(method);
    expect(readLines(block)).toEqual([["{obj}", ".insert(", "{position}", ", ", "{value}", ")"]]);
    const fields = lineFields(block);
    expect(fields).toEqual([
      { slot: "obj", role: "expr" },
      { slot: "position", role: "expr" },
      { slot: "value", role: "expr" },
    ]);
    expect(fields.map((field) => findFieldValue(block, field))).toEqual([list, position, value]);
    expect(fields.map((field) => fieldHint(block, field))).toEqual(["list", "position", "value"]);
    // A call declares no lines, so its statement's own line is one field.
    const call = exprStmt(ast.call("greet"));
    expect(getLinesBlock(call)).toBe(call);
    expect(lineFields(call)).toEqual([{ slot: "expr", role: "expr" }]);
  });

  it("are the statement's own line when its method passes a count of arguments it doesn't take", () => {
    // A line has one field per parameter, so it could write neither a missing nor an extra one.
    for (const args of [[num(5)], [num(0), num(5), num(1)]]) {
      const misfit = exprStmt(ast.method(v("nums"), "insert", ...args));
      expect(getLinesBlock(misfit)).toBe(misfit);
      expect(lineFields(misfit)).toEqual([{ slot: "expr", role: "expr" }]);
    }
  });

  it("write the block's keyword as text, a list of values one field with or without items", () => {
    const shown = print(v("a"), v("b"));
    expect(readLines(shown)).toEqual([["print(", "{args}", ")"]]);
    expect(readLines(ret())).toEqual([["return ", "{value}"]]);
    expect(readLines(ast.brk())).toEqual([]);
    expect(lineFields(shown)).toEqual([{ slot: "args", role: "exprs" }]);
    expect(lineFields(print())).toEqual([{ slot: "args", role: "exprs" }]);
  });
});

describe("a target", () => {
  it("is a value field, its line keeping a target", () => {
    const stmt = assignTo(ast.item(v("nums"), v("i")), num(5));
    const target = { slot: "target", role: "target" } as const;
    const value = { slot: "value", role: "expr" } as const;
    expect(lineFields(stmt)).toEqual([target, value]);
    expect(findFieldValue(stmt, target)).toBe(stmt.target);
    expect(targetSlot(stmt, target)).toMatchObject({ binds: true });
    expect(targetSlot(stmt, value)).toBeUndefined();
    // A new assignment's target is the first empty slot; a click on the target opens it.
    const fields = lineFields(stmt);
    const fresh = getBlockDef("assign").create() as Stmt;
    expect(startField(fresh, lineFields(fresh), null, false)).toEqual(fields[0]);
    expect(startField(stmt, fields, "target", false)).toEqual(fields[0]);
  });

  it("gives the keyboard to the first field that holds a draft, or to the slot clicked", () => {
    const args = { slot: "args", role: "exprs" } as const;
    const unread = print(draft("1, x y"));
    expect(startField(unread, lineFields(unread), null, false)).toEqual(args);
    // A click on a print's values opens its one field.
    const filled = print(num(1), ast.call("abs", v("n")));
    expect(startField(filled, lineFields(filled), "args", false)).toEqual(args);
    expect(startField(filled, lineFields(filled), null, false)).toBeNull();
    expect(startField(print(), lineFields(print()), null, false)).toBeNull();
  });

  it("opens a block the block menu has just inserted on its first draft, else its first field", () => {
    // A new count loop opens on its values, which hold `range()`.
    const fresh = getBlockDef("each").create() as Stmt;
    expect(startField(fresh, lineFields(fresh), null, true)).toEqual({
      slot: "values",
      role: "expr",
    });
    const call = exprStmt(ast.call("abs", v("n")));
    expect(startField(call, lineFields(call), null, true)).toEqual({ slot: "expr", role: "expr" });
    expect(startField(print(), lineFields(print()), null, true)).toEqual({
      slot: "args",
      role: "exprs",
    });
  });

  it("is named by the block's label and the slot's name", () => {
    const target = { slot: "target", role: "target" } as const;
    const set = assign("total", num(1));
    expect(fieldLabel(set, set, target)).toBe("Store a value in a variable, variable");
  });
});

describe("a value line's text (editor.md, Value line)", () => {
  it("writes a value as the emitter does and a draft as typed, and reads a text back", () => {
    expect(fieldText(bin("+", v("x"), num(1)))).toBe("x + 1");
    expect(fieldText(draft("x  +"))).toBe("x  +");
    expect(parseFieldText("x+1", "expr")).toMatchObject({ type: "binop", op: "+" });
    expect(parseFieldText("x +", "expr")).toMatchObject({ type: "draft", text: "x +" });
    expect(parseFieldText("", "expr")).toMatchObject({ type: "draft", text: "" });
    expect(parseFieldText("x + 1", "target")).toMatchObject({ type: "draft", text: "x + 1" });
  });

  it("writes a list of values separated by commas, and reads values, no item, or one draft back", () => {
    expect(fieldText([v("x"), ast.str("a b"), bin("+", v("x"), num(1))])).toBe('x, "a b", x + 1');
    expect(fieldText([])).toBe("");
    expect(fieldText([draft("x,  y z")])).toBe("x,  y z");
    expect(parseFieldText("x, 1+2", "exprs")).toMatchObject([
      { type: "var", name: "x" },
      { type: "binop", op: "+" },
    ]);
    expect(parseFieldText("", "exprs")).toEqual([]);
    expect(parseFieldText("x, y z", "exprs")).toMatchObject([{ type: "draft", text: "x, y z" }]);
    expect(parseFieldText("x,", "exprs")).toMatchObject([{ type: "draft", text: "x," }]);
  });

  it("reads an optional slot's field with no text as no value, and any other field's as a draft", () => {
    const optional = { slot: "value", role: "expr", optional: true } as const;
    expect(parseFieldValue("", optional)).toBeNull();
    expect(parseFieldValue("x", optional)).toMatchObject({ type: "var", name: "x" });
    expect(parseFieldValue("", { slot: "value", role: "expr" })).toMatchObject({
      type: "draft",
      text: "",
    });
  });

  it("shows its slot's hint with no text, or `optional` for an optional slot", () => {
    expect(fieldHint(assign("x", num(1)), { slot: "value", role: "expr" })).toBe("value");
    expect(fieldHint(print(num(1)), { slot: "args", role: "exprs" })).toBe("values");
    expect(fieldHint(ret(num(1)), { slot: "value", role: "expr", optional: true })).toBe(
      "optional",
    );
  });

  it("puts a line break on one line as a space, as in a caption", () => {
    expect(oneLine("x\n+\r\n1")).toBe("x + 1");
  });
});
