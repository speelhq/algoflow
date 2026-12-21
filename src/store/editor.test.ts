// @vitest-environment jsdom
// The selection holds a statement of the open program only (`chart.md`, Editing on the chart,
// Selection and keys): selecting or leading to any other node id throws.
import { describe, expect, it } from "vitest";
import { ast, createTestId } from "@/blocks/testing";
import type { Diagnostic } from "@/lang/types";
import { useEditor } from "./editor";
import { useProgram } from "./program";

const { num, print, ret, v, program } = ast;

describe("the selection", () => {
  const value = v("a");
  const body = ret(value);
  const fn = { id: createTestId(), name: "f", params: ["a"], body: [body] };
  const shown = print(num(1));
  const createDiagnostic = (nodeId: string): Diagnostic => ({
    nodeId,
    code: "E_UNDEFINED",
    params: {},
  });

  it("takes a statement of the open program, a function's statement among them", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    useEditor.getState().select(shown.id);
    expect(useEditor.getState().selectedId).toBe(shown.id);
    useEditor.getState().showDiagnostic(body.id, createDiagnostic(value.id));
    expect(useEditor.getState()).toMatchObject({ selectedId: body.id, editing: true });
    useEditor.getState().select(null);
    expect(useEditor.getState().selectedId).toBeNull();
  });

  it("keeps what Run led to across selections, until Run leads anew or a page opens", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    const led = createDiagnostic(value.id);
    useEditor.getState().showDiagnostic(body.id, led);
    useEditor.getState().select(null);
    useEditor.getState().select(shown.id);
    expect(useEditor.getState().ledDiagnostic).toBe(led);
    const next = createDiagnostic(fn.id);
    useEditor.getState().showDiagnostic(null, next);
    expect(useEditor.getState()).toMatchObject({ selectedId: null, ledDiagnostic: next });
    useEditor.getState().open("problem");
    expect(useEditor.getState().ledDiagnostic).toBeNull();
  });

  it("says where the editor opens while it is open, and keeps the selection once it closes", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    useEditor.getState().selectInserted(shown.id, 3);
    expect(useEditor.getState()).toMatchObject({
      selectedId: shown.id,
      start: { insertedCaret: 3 },
      editing: true,
    });
    useEditor.getState().selectSlot(shown.id, "args");
    expect(useEditor.getState()).toMatchObject({ start: { slot: "args" }, editing: true });
    useEditor.getState().closeEditor();
    const closed = { selectedId: shown.id, start: null, editing: false };
    expect(useEditor.getState()).toMatchObject(closed);
    useEditor.getState().select(shown.id);
    useEditor.getState().selectWithoutEditor(shown.id);
    expect(useEditor.getState()).toMatchObject(closed);
  });

  it("opens a line of Variables, and closes it on a second toggle or with every line", () => {
    useEditor.getState().toggleLine("nums");
    useEditor.getState().toggleLine("grid");
    useEditor.getState().toggleLine("nums");
    expect([...useEditor.getState().openLines]).toEqual(["grid"]);
    useEditor.getState().closeLines();
    expect(useEditor.getState().openLines.size).toBe(0);
  });

  it("clears when an edit or an undo removes the selected statement", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    useEditor.getState().select(body.id);
    useProgram.setState({ program: program([shown], { functions: [{ ...fn, body: [] }] }) });
    expect(useEditor.getState()).toMatchObject({ selectedId: null, editing: false });
  });

  it("refuses a function, an expression, and a node id the program doesn't hold", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    for (const id of [fn.id, value.id, createTestId()]) {
      expect(() => useEditor.getState().select(id)).toThrow();
      expect(() => useEditor.getState().showDiagnostic(id, createDiagnostic(id))).toThrow();
    }
    expect(useEditor.getState().selectedId).toBeNull();
  });
});
