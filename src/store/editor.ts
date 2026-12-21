// Editor-side UI state of a page: the panel tab, the selected node and how many selections
// the page has made, whether its editor is open and the slot a click on it chose, the block
// hovered as a Python line or a chart node, whether the canvas shows the solution, the diagnostic
// Run or Submit led to, whether the learner is filling a field, and the lines of `Variables` the
// learner opened.
import { create } from "zustand";
import type { Diagnostic, NodeId } from "@/lang/types";
import { isStatement } from "@/lang/scope";
import { useProgram } from "./program";

export type PanelTab = "problem" | "result" | "python";

/** The panel's tabs, in order: `Problem` only on a page with a challenge. */
export function panelTabs(challenge: boolean): readonly [PanelTab, ...PanelTab[]] {
  return challenge ? ["problem", "result", "python"] : ["result", "python"];
}

/**
 * The block under a mouse or a pen, and where: its `line` of the Python tab, which the chart
 * outlines, or its `chartNode`, whose lines the tab lights (`pages.md`, Panel, Python tab).
 */
export type Hovered = { id: NodeId; on: "line" | "chartNode" };

export type EditorState = {
  tab: PanelTab;
  selectedId: NodeId | null;
  /**
   * How many times `select`, `selectInserted`, and `lead` have set the selection, so the canvas
   * scrolls the selected block's chart node into sight at each selection, a selection of the
   * block already selected included (`chart.md`, Zoom and highlight).
   */
  selections: number;
  /**
   * The slot the editor opens focused on: the one clicked on the chart node, an argument of the
   * method whose lines a statement shows named by its parameter (`NotationSpan`).
   */
  slot: string | null;
  /**
   * In a block that the block menu has just inserted, where the caret goes in the field it opens
   * on: where a choice of the operation it holds puts it (`editor.md`, Block editor).
   */
  insertedCaret: number | null;
  /** The selected node's editor is open; a press outside it closes it and keeps the selection. */
  editing: boolean;
  hovered: Hovered | null;
  solution: boolean;
  /**
   * The diagnostic `Run` or `Submit` last led to (`run.md`, Run bar, Starting a run), shown in its
   * owner's editor while the program still has it, however often the editor closes and opens again
   * (`editor.md`, Value line, Drafts).
   */
  ledDiagnostic: Diagnostic | null;
  /**
   * The learner is filling the field of the open editor that has the keyboard, which therefore
   * shows no message (`editor.md`, Block editor, Diagnostics).
   */
  filling: boolean;
  /**
   * The paths of the lines of `Variables` the learner opened (`variableLines()`), kept across
   * steps, frames, and runs until the learner closes them or another program opens (`pages.md`,
   * Result tab).
   */
  openLines: ReadonlySet<string>;
  setTab: (tab: PanelTab) => void;
  /** Selects a node and opens its editor, on `slot` when clicked; `edit: false` only selects. */
  select: (id: NodeId | null, slot?: string, edit?: boolean) => void;
  closeEditor: () => void;
  /** Selects the block the block menu has just inserted and opens its editor, its caret at `caret`. */
  selectInserted: (id: NodeId, caret: number) => void;
  setFilling: (filling: boolean) => void;
  setHovered: (hovered: Hovered | null) => void;
  showSolution: (shown: boolean) => void;
  /**
   * `Run` or `Submit` leads to `diagnostic`: selects `owner`, the statement holding it, and opens
   * its editor, where the learner is filling no field until the next change to a text, or selects
   * nothing for a function's, whose editor isn't built.
   */
  lead: (owner: NodeId | null, diagnostic: Diagnostic) => void;
  /** Opens the line of `Variables` at `path`, or closes it when it is open. */
  toggleLine: (path: string) => void;
  /** Closes every line of `Variables`, because another program opens. */
  closeLines: () => void;
  /** A page opens on its first tab, with nothing selected and its own chart shown. */
  open: (tab: PanelTab) => void;
};

/**
 * `id`, when it is a statement of the open program; the selection holds a statement only
 * (`chart.md`, Editing on the chart, Selection and keys), so any other node id throws.
 */
function requireStatement(id: NodeId): NodeId {
  if (!isStatement(useProgram.getState().program, id)) throw new Error(`${id} is no statement`);
  return id;
}

export const useEditor = create<EditorState>()((set) => ({
  tab: "problem",
  selectedId: null,
  selections: 0,
  slot: null,
  insertedCaret: null,
  editing: false,
  hovered: null,
  solution: false,
  ledDiagnostic: null,
  filling: false,
  openLines: new Set(),
  setTab: (tab) => set({ tab }),
  select: (id, slot, edit = true) =>
    set((s) => ({
      selectedId: id === null ? null : requireStatement(id),
      selections: s.selections + 1,
      slot: slot ?? null,
      insertedCaret: null,
      editing: id !== null && edit,
      filling: false,
    })),
  selectInserted: (id, caret) =>
    set((s) => ({
      selectedId: requireStatement(id),
      selections: s.selections + 1,
      slot: null,
      insertedCaret: caret,
      editing: true,
      filling: true,
    })),
  closeEditor: () => set({ editing: false, filling: false }),
  setFilling: (filling) => set({ filling }),
  // The same block hovered on the same side keeps the state, so its readers don't render again.
  setHovered: (hovered) =>
    set((s) => (s.hovered?.id === hovered?.id && s.hovered?.on === hovered?.on ? s : { hovered })),
  showSolution: (shown) => set({ solution: shown }),
  toggleLine: (path) =>
    set(({ openLines }) => {
      const rows = new Set(openLines);
      if (!rows.delete(path)) rows.add(path);
      return { openLines: rows };
    }),
  closeLines: () => set({ openLines: new Set() }),
  lead: (owner, diagnostic) =>
    set((s) => ({
      selectedId: owner === null ? null : requireStatement(owner),
      selections: s.selections + 1,
      slot: null,
      insertedCaret: null,
      editing: owner !== null,
      filling: false,
      ledDiagnostic: diagnostic,
      solution: false,
    })),
  open: (tab) =>
    set({
      tab,
      selectedId: null,
      slot: null,
      insertedCaret: null,
      editing: false,
      filling: false,
      hovered: null,
      solution: false,
      ledDiagnostic: null,
    }),
}));

// An undo or a redo can remove the selected statement, and the selection then clears, so it
// always holds a statement of the open program.
useProgram.subscribe(({ program }) => {
  const { selectedId, select } = useEditor.getState();
  if (selectedId !== null && !isStatement(program, selectedId)) select(null);
});
