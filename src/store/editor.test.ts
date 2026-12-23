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
    useEditor.getState().lead(body.id, createDiagnostic(value.id));
    expect(useEditor.getState()).toMatchObject({ selectedId: body.id, editing: true });
    useEditor.getState().select(null);
    expect(useEditor.getState().selectedId).toBeNull();
  });

  it("counts each selection, of the block already selected too", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    const { selections } = useEditor.getState();
    useEditor.getState().select(shown.id);
    useEditor.getState().select(shown.id, undefined, false);
    useEditor.getState().lead(shown.id, createDiagnostic(shown.id));
    useEditor.getState().selectInserted(shown.id, 0);
    expect(useEditor.getState()).toMatchObject({
      selectedId: shown.id,
      selections: selections + 4,
    });
  });

  it("keeps what Run led to across selections, until Run leads anew or a page opens", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    const led = createDiagnostic(value.id);
    useEditor.getState().lead(body.id, led);
    useEditor.getState().select(null);
    useEditor.getState().select(shown.id);
    expect(useEditor.getState().ledDiagnostic).toBe(led);
    const next = createDiagnostic(fn.id);
    useEditor.getState().lead(null, next);
    expect(useEditor.getState()).toMatchObject({ selectedId: null, ledDiagnostic: next });
    useEditor.getState().open("problem");
    expect(useEditor.getState().ledDiagnostic).toBeNull();
  });

  it("says that the learner is filling a field from an insertion on, until Run leads or it closes", () => {
    useProgram.setState({ program: program([shown], { functions: [fn] }) });
    const filling = () => useEditor.getState().filling;
    useEditor.getState().selectInserted(shown.id, 0);
    expect(filling()).toBe(true);
    useEditor.getState().lead(shown.id, createDiagnostic(shown.id));
    expect(filling()).toBe(false);
    useEditor.getState().setFilling(true);
    useEditor.getState().closeEditor();
    expect(filling()).toBe(false);
    useEditor.getState().setFilling(true);
    useEditor.getState().select(shown.id);
    expect(filling()).toBe(false);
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
      expect(() => useEditor.getState().lead(id, createDiagnostic(id))).toThrow();
    }
    expect(useEditor.getState().selectedId).toBeNull();
  });
});
