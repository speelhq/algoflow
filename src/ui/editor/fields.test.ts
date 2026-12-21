// The editor's lines are a label and a notation each, as the block definition declares them; a
// field of the lines is named by the block's label and the slot's name, and a for's variable, which
// the application names, is drawn as text.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { getBlockDef } from "@/blocks/registry";
import type { Stmt } from "@/lang/types";
import {
  editedLines,
  fieldBeside,
  fieldHint,
  fieldLabel,
  fieldText,
  stmtFields,
  oneLine,
  startField,
  targetSlot,
  parseFieldText,
  parseFieldValue,
  findFieldValue,
  receiverKind,
  writeField,
} from "./fields";

const { assign, assignTo, print, each, range, num, v, exprStmt, ret, bin, draft } = ast;

describe("fieldLabel", () => {
  it("names a field by the label the statement shows and the slot's name", () => {
    const set = assign("total", num(1));
    const field = (name: string) => ({ name, role: "expr" as const });
    expect(fieldLabel(set, field("value"))).toBe("Store a value in a variable, value");
    expect(fieldLabel(print(v("total")), field("args"))).toBe("Print values to Output, values");
    expect(fieldLabel(each("i", range(num(3)), []), field("values"))).toBe(
      "Repeat for each value, values",
    );
    // A statement that holds a call shows the call's label, and its own once the call is cleared
    // (blocks.md, Methods).
    expect(fieldLabel(exprStmt(ast.call("max", v("a"), num(1))), field("expr"))).toBe(
      "Larger of two, call",
    );
    expect(fieldLabel(exprStmt(draft("")), field("expr"))).toBe("Call, call");
  });
});

describe("the lines the editor shows (blocks.md, Editor lines)", () => {
  /** Each line as its tokens, a slot drawn as its value marked with `=`. */
  const readLines = (stmt: Stmt) =>
    editedLines(stmt).map(({ tokens }) =>
      tokens.map(({ token, drawn }) =>
        "text" in token ? token.text : `${drawn ? "=" : ""}{${token.placeholder}}`,
      ),
    );

  it("are a loop's one line, its variable drawn as text and its values one field", () => {
    const loop = each("i", range(num(1), v("n")), []);
    expect(readLines(loop)).toEqual([["for ", "={var}", " in ", "{values}"]]);
    expect(stmtFields(loop)).toEqual([{ name: "values", role: "expr" }]);
  });

  it("gives the field beside one in reading order, and none past either end", () => {
    const fields = stmtFields(assign("total", bin("+", v("total"), num(1))));
    const [first, last] = fields;
    expect(fieldBeside(fields, first!, 1)).toEqual(last);
    expect(fieldBeside(fields, last!, -1)).toEqual(first);
    expect(fieldBeside(fields, last!, 1)).toBeUndefined();
    expect(fieldBeside(fields, first!, -1)).toBeUndefined();
  });

  it("draws a return's value field whether the return holds a value or not", () => {
    const field = { name: "value", role: "expr", optional: true } as const;
    expect(stmtFields(ret())).toEqual([field]);
    expect(stmtFields(ret(num(1)))).toEqual([field]);
    expect(findFieldValue(ret(), field)).toBeUndefined();
    expect(fieldText(null)).toBe("");
  });

  it("write the block's keyword as text, a list of values one field with or without items", () => {
    const shown = print(v("a"), v("b"));
    expect(readLines(shown)).toEqual([["print(", "{args}", ")"]]);
    expect(readLines(ret())).toEqual([["return ", "{value}"]]);
    expect(readLines(ast.brk())).toEqual([]);
    expect(stmtFields(shown)).toEqual([{ name: "args", role: "exprs" }]);
    expect(stmtFields(print())).toEqual([{ name: "args", role: "exprs" }]);
  });
});

describe("a target", () => {
  it("is a value field, its line keeping a target", () => {
    const stmt = assignTo(ast.item(v("nums"), v("i")), num(5));
    const target = { name: "target", role: "target" } as const;
    const value = { name: "value", role: "expr" } as const;
    expect(stmtFields(stmt)).toEqual([target, value]);
    expect(findFieldValue(stmt, target)).toBe(stmt.target);
    expect(targetSlot(stmt, target)).toMatchObject({ binds: true });
    expect(targetSlot(stmt, value)).toBeUndefined();
    // A new assignment's target is the first empty slot; a click on the target opens it.
    const fields = stmtFields(stmt);
    const fresh = getBlockDef("assign").create() as Stmt;
    expect(startField(fresh, stmtFields(fresh), null)).toEqual(fields[0]);
    expect(startField(stmt, fields, { slot: "target" })).toEqual(fields[0]);
  });

  it("gives the keyboard to the first field that holds a draft, or to the slot clicked", () => {
    const args = { name: "args", role: "exprs" } as const;
    const unread = print(draft("1, x y"));
    expect(startField(unread, stmtFields(unread), null)).toEqual(args);
    // A click on a print's values opens its one field.
    const filled = print(num(1), ast.call("abs", v("n")));
    expect(startField(filled, stmtFields(filled), { slot: "args" })).toEqual(args);
    expect(startField(filled, stmtFields(filled), null)).toBeNull();
    expect(startField(print(), stmtFields(print()), null)).toBeNull();
  });

  it("opens a block the block menu has just inserted on its first draft, else its first field", () => {
    // A new count loop opens on its values, which hold `range()`.
    const fresh = getBlockDef("each").create() as Stmt;
    expect(startField(fresh, stmtFields(fresh), { insertedCaret: 0 })).toEqual({
      name: "values",
      role: "expr",
    });
    const call = exprStmt(ast.call("abs", v("n")));
    expect(startField(call, stmtFields(call), { insertedCaret: 0 })).toEqual({
      name: "expr",
      role: "expr",
    });
    expect(startField(print(), stmtFields(print()), { insertedCaret: 0 })).toEqual({
      name: "args",
      role: "exprs",
    });
  });

  it("is named by the block's label and the slot's name", () => {
    const target = { name: "target", role: "target" } as const;
    expect(fieldLabel(assign("total", num(1)), target)).toBe(
      "Store a value in a variable, variable",
    );
  });
});

describe("a statement that holds a method (blocks.md, Methods)", () => {
  /** Each line as its tokens, each placeholder in braces. */
  const readLines = (stmt: Stmt) =>
    editedLines(stmt).map(({ tokens }) =>
      tokens.map(({ token }) => ("text" in token ? token.text : `{${token.placeholder}}`)),
    );
  const insert = () => exprStmt(ast.method(v("nums"), "insert", num(1), v("x")));

  it("shows the method's line, a field for its receiver and each argument", () => {
    const stmt = insert();
    expect(readLines(stmt)).toEqual([["{obj}", ".insert(", "{position}", ", ", "{value}", ")"]]);
    expect(stmtFields(stmt)).toEqual([
      { name: "obj", role: "expr" },
      { name: "position", role: "expr" },
      { name: "value", role: "expr" },
    ]);
    expect(stmtFields(stmt).map((field) => fieldLabel(stmt, field))).toEqual([
      "Add an item at a position, list",
      "Add an item at a position, position",
      "Add an item at a position, value",
    ]);
    expect(stmtFields(stmt).map((field) => fieldHint(stmt, field))).toEqual([
      "list",
      "position",
      "value",
    ]);
    expect(findFieldValue(stmt, { name: "position", role: "expr" })).toMatchObject({ value: 1 });
  });

  it("shows its own line while the arguments don't fit the method's parameters", () => {
    const short = exprStmt(ast.method(v("nums"), "insert", num(5)));
    expect(readLines(short)).toEqual(readLines(exprStmt(ast.call("abs", v("n")))));
    expect(stmtFields(short)).toEqual([{ name: "expr", role: "expr" }]);
    expect(fieldLabel(short, { name: "expr", role: "expr" })).toBe(
      "Add an item at a position, call",
    );
  });

  it("writes an argument at its parameter's place, keeping the others, and the receiver", () => {
    const stmt = insert();
    const program = ast.program([stmt]);
    const position = { name: "position", role: "expr" } as const;
    const moved = writeField(program, stmt.id, position, num(-1)).main[0]!;
    expect(
      stmtFields(moved).map((field) => fieldText(findFieldValue(moved, field) ?? null)),
    ).toEqual(["nums", "-1", "x"]);
    const obj = { name: "obj", role: "expr" } as const;
    const other = writeField(program, stmt.id, obj, v("evens")).main[0]!;
    expect(fieldText(findFieldValue(other, obj) ?? null)).toBe("evens");
    const drafted = writeField(program, stmt.id, position, draft("1 +")).main[0]!;
    expect(findFieldValue(drafted, position)).toMatchObject({ type: "draft", text: "1 +" });
  });

  it("makes its receiver's field a receiver of the method's kind (editor.md, Receivers)", () => {
    const stmt = insert();
    expect(stmtFields(stmt).map((field) => receiverKind(stmt, field))).toEqual([
      "list",
      undefined,
      undefined,
    ]);
  });

  it("opens on the part clicked on the chart node", () => {
    const stmt = insert();
    expect(startField(stmt, stmtFields(stmt), { slot: "value" })).toEqual({
      name: "value",
      role: "expr",
    });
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
    const optional = { name: "value", role: "expr", optional: true } as const;
    expect(parseFieldValue("", optional)).toBeNull();
    expect(parseFieldValue("x", optional)).toMatchObject({ type: "var", name: "x" });
    expect(parseFieldValue("", { name: "value", role: "expr" })).toMatchObject({
      type: "draft",
      text: "",
    });
  });

  it("shows its slot's hint with no text, or `optional` for an optional slot", () => {
    expect(fieldHint(assign("x", num(1)), { name: "value", role: "expr" })).toBe("value");
    expect(fieldHint(print(num(1)), { name: "args", role: "exprs" })).toBe("values");
    expect(fieldHint(ret(num(1)), { name: "value", role: "expr" })).toBe("optional");
  });

  it("puts a line break on one line as a space, as in a caption", () => {
    expect(oneLine("x\n+\r\n1")).toBe("x + 1");
  });
});
