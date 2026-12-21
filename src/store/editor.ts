// Editor-side UI state of a page: the panel tab, the selected node, whether its editor is
// open and where it opens, the node outlined from a hovered Python line,
// whether the canvas shows the solution, the diagnostic Run or Submit led to, the statement
// whose editor has a field with the keyboard, and the lines of `Variables` the learner opened.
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
 * Where the selected statement's editor opens (`editor.md`, Block editor): on the slot clicked on
 * its chart node, an argument of the method whose lines a statement shows named by its parameter
 * (`NotationSpan`); in a block that the block menu has just inserted, with the caret where a choice
 * of the operation its field holds puts it; or neither.
 */
export type EditorStart = { slot: string } | { insertedCaret: number } | null;

export type EditorState = {
  tab: PanelTab;
  selectedId: NodeId | null;
  start: EditorStart;
  /** The selected node's editor is open; a press outside it closes it and keeps the selection. */
  editing: boolean;
  hoveredId: NodeId | null;
  solution: boolean;
  /**
   * The diagnostic `Run` or `Submit` last led to (`run.md`, Run bar, Starting a run), shown in its
   * owner's editor while the program still has it, however often the editor closes and opens again
   * (`editor.md`, Value line, Drafts).
   */
  ledDiagnostic: Diagnostic | null;
  /**
   * The statement a field of whose lines has the keyboard, which the learner hasn't finished
   * (`chart.md`, Editing on the chart, Diagnostics).
   */
  typing: NodeId | null;
  /**
   * The paths of the lines of `Variables` the learner opened (`variableLines()`), kept across
   * steps, frames, and runs until the learner closes them or another program opens (`pages.md`,
   * Result tab).
   */
  openLines: ReadonlySet<string>;
  setTab: (tab: PanelTab) => void;
  /** Selects statement `id` and opens its editor, or selects nothing for `null`. */
  select: (id: NodeId | null) => void;
  /** Selects statement `id` and opens its editor on `slot`, which a click on its chart node chose. */
  selectSlot: (id: NodeId, slot: string) => void;
  /**
   * Selects statement `id` and leaves its editor closed, as a click on its line of the `Python` tab
   * does (`pages.md`, Python tab), or selects nothing for `null`.
   */
  selectWithoutEditor: (id: NodeId | null) => void;
  closeEditor: () => void;
  /** Selects the block the block menu has just inserted and opens its editor, its caret at `caret`. */
  selectInserted: (id: NodeId, caret: number) => void;
  setTyping: (id: NodeId | null) => void;
  setHovered: (id: NodeId | null) => void;
  showSolution: (shown: boolean) => void;
  /**
   * `Run` or `Submit` leads to `diagnostic`: selects `owner`, the statement holding it, and opens
   * its editor, or selects nothing for a function's, whose editor isn't built.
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

/**
 * The fields of a selection: statement `id`, or nothing, with its editor open on `start` or closed.
 * Every action that selects builds them here, so they always agree.
 */
function toSelection(
  id: NodeId | null,
  editor: { start: EditorStart } | "closed",
): Pick<EditorState, "selectedId" | "start" | "editing"> {
  const open = id !== null && editor !== "closed";
  return {
    selectedId: id === null ? null : requireStatement(id),
    start: open ? editor.start : null,
    editing: open,
  };
}

export const useEditor = create<EditorState>()((set) => ({
  tab: "problem",
  selectedId: null,
  start: null,
  editing: false,
  hoveredId: null,
  solution: false,
  ledDiagnostic: null,
  typing: null,
  openLines: new Set(),
  setTab: (tab) => set({ tab }),
  select: (id) => set(toSelection(id, { start: null })),
  selectSlot: (id, slot) => set(toSelection(id, { start: { slot } })),
  selectWithoutEditor: (id) => set(toSelection(id, "closed")),
  selectInserted: (id, caret) => set(toSelection(id, { start: { insertedCaret: caret } })),
  closeEditor: () => set(({ selectedId }) => toSelection(selectedId, "closed")),
  setTyping: (id) => set({ typing: id }),
  setHovered: (id) => set({ hoveredId: id }),
  showSolution: (shown) => set({ solution: shown }),
  toggleLine: (path) =>
    set(({ openLines }) => {
      const rows = new Set(openLines);
      if (!rows.delete(path)) rows.add(path);
      return { openLines: rows };
    }),
  closeLines: () => set({ openLines: new Set() }),
  lead: (owner, diagnostic) =>
    set({ ...toSelection(owner, { start: null }), ledDiagnostic: diagnostic, solution: false }),
  open: (tab) =>
    set({
      ...toSelection(null, "closed"),
      tab,
      hoveredId: null,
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
