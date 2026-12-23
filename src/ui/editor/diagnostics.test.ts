// Which diagnostics an editor shows, below which line, and which chart nodes show the mark.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import type { Diagnostic, Program, Stmt } from "@/lang/types";
import { validate } from "@/lang/validate";
import { estimatedWidth, findBlockNode } from "@/ui/chart/layout";
import { getLayout } from "@/ui/chart/testing";
import { editorDiagnostics, flaggedOwners, lineMessages } from "./diagnostics";
import { editedLines, stmtFields, type Field } from "./fields";

const { assign, assignTo, bin, brk, call, draft, empty, item, num, print, ret, v, program } = ast;

/** The diagnostic of `code` that `p` has, which Run leads to. */
function ledTo(p: Program, code: Diagnostic["code"]): Diagnostic {
  const found = validate(p).find((d) => d.code === code);
  if (!found) throw new Error(`no ${code}`);
  return found;
}

/** The code and the field of each diagnostic that the editor of `stmt` shows. */
const shownFields = (
  p: Program,
  stmt: Stmt,
  led: Diagnostic | null = null,
  filled: Field | null = null,
) =>
  editorDiagnostics(p, stmt.id, led, filled).map(({ diagnostic, field }) => [
    diagnostic.code,
    field?.name ?? null,
  ]);

describe("flaggedOwners (chart.md, Editing on the chart, Diagnostics)", () => {
  it("has a function for its own diagnostic, whose mark its Start shows, and the statement of an expression", () => {
    const twice = { id: createTestId(), name: "twice", params: ["a", "a"], body: [ret(v("a"))] };
    const shown = print(call("missing"));
    const p = program([assign("n", num(1)), shown], { functions: [twice] });
    expect([...flaggedOwners(p, null)]).toEqual([twice.id, shown.id]);
    const chart = getLayout(p, { routine: twice.id, inputs: {}, measure: estimatedWidth });
    expect(findBlockNode(chart.nodes, twice.id)?.part).toBe("start");
  });

  it("has a statement for a draft only once Run led to the draft", () => {
    const typed = assign("x", draft("1 +"));
    const unfinished = print(empty());
    const unknown = print(draft("xs.nope()"));
    const undefinedName = print(v("y"));
    const p = program([typed, unfinished, unknown, undefinedName]);
    expect(validate(p).map((d) => d.code)).toEqual([
      "E_PARSE_SYNTAX",
      "E_EMPTY_SLOT",
      "E_UNKNOWN_CALL",
      "E_UNDEFINED",
    ]);
    expect([...flaggedOwners(p, null)]).toEqual([undefinedName.id]);
    const led = ledTo(p, "E_EMPTY_SLOT");
    expect([...flaggedOwners(p, led)]).toEqual([unfinished.id, undefinedName.id]);
  });
});

describe("editorDiagnostics (editor.md, Block editor, Diagnostics)", () => {
  it("finds the field that has the node, at any depth", () => {
    const stored = assign("x", bin("+", num(1), v("a")));
    expect(shownFields(program([stored]), stored)).toEqual([["E_UNDEFINED", "value"]]);
    const badName = assign("myTotal", num(1));
    expect(shownFields(program([badName]), badName)).toEqual([["E_BAD_NAME", "target"]]);
    const position = assignTo(item(v("xs"), v("i")), num(1));
    const p = program([position], { inputs: [{ name: "xs", kind: "list" }] });
    expect(shownFields(p, position)).toEqual([["E_UNDEFINED", "target"]]);
  });

  it("gives no field for a fault of the statement itself", () => {
    const stray = brk();
    expect(shownFields(program([stray]), stray)).toEqual([["E_BREAK_OUTSIDE", null]]);
  });

  it("leaves out the diagnostics of the field that the learner is filling", () => {
    const both = assign("myTotal", v("tot"));
    const p = program([both]);
    const [target, value] = stmtFields(both);
    expect(shownFields(p, both)).toEqual([
      ["E_UNDEFINED", "value"],
      ["E_BAD_NAME", "target"],
    ]);
    expect(shownFields(p, both, null, value)).toEqual([["E_BAD_NAME", "target"]]);
    expect(shownFields(p, both, null, target)).toEqual([["E_UNDEFINED", "value"]]);
  });

  it("shows a draft only once Run led to it, underlined from the error", () => {
    const drafted = print(draft("1 +"));
    const p = program([drafted]);
    expect(editorDiagnostics(p, drafted.id, null, null)).toEqual([]);
    const syntax = ledTo(p, "E_PARSE_SYNTAX");
    expect(editorDiagnostics(p, drafted.id, syntax, null)).toEqual([
      { diagnostic: syntax, field: stmtFields(drafted)[0], underlineFrom: 3 },
    ]);
    // A target's text that parses as no target is underlined in full, and a value isn't.
    const notTarget = assignTo(draft("a + 1"), v("b"));
    const q = program([notTarget]);
    const led = ledTo(q, "E_NOT_TARGET");
    expect(
      editorDiagnostics(q, notTarget.id, led, null).map(({ underlineFrom }) => underlineFrom),
    ).toEqual([0, null]);
  });

  it("shows the draft that Run led to until the slot has another", () => {
    const drafted = print(draft("1 +"));
    const led = ledTo(program([drafted]), "E_PARSE_SYNTAX");
    const other = { ...drafted, args: [draft("1 +")] };
    expect(shownFields(program([assign("n", num(1)), drafted]), drafted, led)).toHaveLength(1);
    expect(shownFields(program([other]), other, led)).toEqual([]);
  });
});

describe("lineMessages (editor.md, Block editor, Diagnostics)", () => {
  /** The text and the fields' names of each message below each line of `stmt`. */
  const below = (p: Program, stmt: Stmt) =>
    lineMessages(editedLines(stmt), editorDiagnostics(p, stmt.id, null, null)).map((messages) =>
      messages.map(({ text, fields }) => [text, fields.map((field) => field.name)]),
    );

  it("puts a message once below the line of its fields", () => {
    const twice = assignTo(item(v("total"), num(0)), bin("+", v("total"), v("total")));
    const [fields] = below(program([twice]), twice);
    expect(fields).toEqual([["Variable total has no value yet", ["target", "value", "value"]]]);
  });

  it("puts the message of no field below the last line, or alone for a block with no line", () => {
    const stray = brk();
    expect(below(program([stray]), stray)).toEqual([[["This block only works inside a loop", []]]]);
    const back = ret(num(1));
    expect(below(program([back]), back)).toEqual([[["Return only works inside a function", []]]]);
  });
});
