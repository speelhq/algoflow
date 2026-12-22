// The page's keyboard table (`pages.md`, Keyboard) as one list of its actions, each with the key
// combinations that press it: the page acts on the list, Help draws its rows from it, and the run
// bar's tips name its keys. Ctrl/Cmd+Enter is the play button; in run mode → steps, ← goes back,
// Ctrl/Cmd+→ skips; Esc clears the breakpoint while running, else stops a run, else clears the
// selection; Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo, Ctrl/Cmd+D duplicates the selected
// block, and Delete and Backspace remove it while its editor is closed. Shift+→ (Step over) joins
// the list with the action itself: the driver has no Step over. A key goes to the page only when
// nothing focused owns it.
import { useEffect } from "react";
import { t } from "@/i18n/t";
import { duplicateStmt, removeStmt } from "@/lang/edit";
import { useEditor } from "@/store/editor";
import { currentMode, canEdit, isRunMode } from "@/store/mode";
import { useProgram } from "@/store/program";
import { useRun } from "@/store/run";
import { apply } from "@/ui/editor/edits";
import { togglePlay } from "./actions";

/** A key that the keyboard table names, by its `KeyboardEvent.key`. */
type KeyName =
  | "Delete"
  | "Backspace"
  | "z"
  | "d"
  | "Enter"
  | "ArrowLeft"
  | "ArrowRight"
  | "ArrowUp"
  | "ArrowDown"
  | "Escape"
  | "Tab";

/** A key combination of the keyboard table: a key, and whether Ctrl or Cmd and Shift are held. */
export type Combo = { key: KeyName; mod: boolean; shift: boolean };

/** The rows of Help's keyboard table that the page's own actions fill. */
type PageRow = "delete" | "undo" | "duplicate" | "run" | "step" | "skip" | "escape";

/** The rows of Help's keyboard table that the block editor fills, whose handlers act on them. */
type EditorRow = "tab" | "highlight" | "caret" | "enter";

/** An action of the page's keyboard table, with the combinations that press it. */
export type PageKey = {
  /** Its row of Help, which actions such as undo and redo share. */
  row: PageRow;
  combos: readonly Combo[];
  /** Acts on the page, or returns false when it can't act now, so the key keeps its default. */
  act: () => boolean;
};

/** One row of Help's keyboard table: what it does, under `app.help.keys`, and its combinations. */
export type HelpRow = { row: PageRow | EditorRow; combos: readonly Combo[] };

/** An action of run mode, which leaves the key its default outside run mode. */
function toRunModeAct(act: () => void): () => boolean {
  return () => {
    if (!isRunMode(currentMode())) return false;
    act();
    return true;
  };
}

/**
 * Undo or redo, which act only in build mode and take their key in every mode, so the browser never
 * undoes in their place.
 */
function toHistoryAct(act: "undo" | "redo"): () => boolean {
  return () => {
    if (canEdit(currentMode())) useProgram.getState()[act]();
    return true;
  };
}

export const PLAY_KEY: PageKey = {
  row: "run",
  combos: [{ key: "Enter", mod: true, shift: false }],
  act: () => {
    togglePlay();
    return true;
  },
};

export const STEP_KEY: PageKey = {
  row: "step",
  combos: [{ key: "ArrowRight", mod: false, shift: false }],
  act: toRunModeAct(() => useRun.getState().stepOnce()),
};

export const BACK_KEY: PageKey = {
  row: "step",
  combos: [{ key: "ArrowLeft", mod: false, shift: false }],
  act: toRunModeAct(() => void useRun.getState().back()),
};

export const SKIP_KEY: PageKey = {
  row: "skip",
  combos: [{ key: "ArrowRight", mod: true, shift: false }],
  act: toRunModeAct(() => void useRun.getState().skip()),
};

export const ESCAPE_KEY: PageKey = {
  row: "escape",
  combos: [{ key: "Escape", mod: false, shift: false }],
  act: () => {
    const mode = currentMode();
    const run = useRun.getState();
    if (!isRunMode(mode)) useEditor.getState().select(null);
    else if (mode === "running" && run.breakpoint !== null) run.setBreakpoint(null);
    else run.stop();
    return true;
  },
};

/** The keyboard table's actions on the page, in the order of Help's rows. */
export const PAGE_KEYS: readonly PageKey[] = [
  {
    row: "delete",
    combos: [
      { key: "Delete", mod: false, shift: false },
      { key: "Backspace", mod: false, shift: false },
    ],
    act: () => {
      const { selectedId: selected, editing } = useEditor.getState();
      // While its editor is open, the block stays, wherever the keyboard is (`editor.md`, Block
      // editor).
      if (!selected || editing) return false;
      if (apply((program) => removeStmt(program, selected))) useEditor.getState().select(null);
      return true;
    },
  },
  { row: "undo", combos: [{ key: "z", mod: true, shift: false }], act: toHistoryAct("undo") },
  { row: "undo", combos: [{ key: "z", mod: true, shift: true }], act: toHistoryAct("redo") },
  {
    row: "duplicate",
    combos: [{ key: "d", mod: true, shift: false }],
    act: () => {
      const selected = useEditor.getState().selectedId;
      if (!selected) return false;
      apply((program) => duplicateStmt(program, selected));
      return true;
    },
  },
  PLAY_KEY,
  STEP_KEY,
  BACK_KEY,
  SKIP_KEY,
  ESCAPE_KEY,
];

/** The block editor's rows of Help, after the page's. */
const EDITOR_ROWS: readonly HelpRow[] = [
  {
    row: "tab",
    combos: [
      { key: "Tab", mod: false, shift: false },
      { key: "Tab", mod: false, shift: true },
    ],
  },
  {
    row: "highlight",
    combos: [
      { key: "ArrowUp", mod: false, shift: false },
      { key: "ArrowDown", mod: false, shift: false },
    ],
  },
  {
    row: "caret",
    combos: [
      { key: "ArrowLeft", mod: false, shift: false },
      { key: "ArrowRight", mod: false, shift: false },
    ],
  },
  { row: "enter", combos: [{ key: "Enter", mod: false, shift: false }] },
];

/** Help's keyboard table: the rows of the page's actions, in their order, then the editor's. */
export const HELP_ROWS: readonly HelpRow[] = [...toPageRows(), ...EDITOR_ROWS];

/** The rows of the page's actions, each with the combinations of every action it holds. */
function toPageRows(): HelpRow[] {
  const rows: { row: PageRow; combos: Combo[] }[] = [];
  for (const { row, combos } of PAGE_KEYS) {
    const found = rows.find((candidate) => candidate.row === row);
    if (found) found.combos.push(...combos);
    else rows.push({ row, combos: [...combos] });
  }
  return rows;
}

/** Key combinations as Help and a tip write them, such as `Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z`. */
export function toKeysText(combos: readonly Combo[]): string {
  return combos
    .map((combo) => {
      const key = t(`app.help.key.${combo.key}`);
      const shifted = combo.shift ? t("app.help.combo.shift", { key }) : key;
      return combo.mod ? t("app.help.combo.mod", { key: shifted }) : shifted;
    })
    .reduce((list, text) => t("app.help.combo.list", { list, key: text }));
}

type KeyEventLike = Pick<
  KeyboardEvent,
  "target" | "key" | "ctrlKey" | "metaKey" | "shiftKey" | "getModifierState"
>;

/** Whether `event` presses `combo`, with no other of Ctrl or Cmd and Shift held. */
function matchesCombo(event: KeyEventLike, combo: Combo): boolean {
  return (
    event.key.toLowerCase() === combo.key.toLowerCase() &&
    (event.ctrlKey || event.metaKey) === combo.mod &&
    event.shiftKey === combo.shift
  );
}

/**
 * Whether a value line owns a key: every key but Esc and the combinations with Ctrl or Cmd that the
 * table names, which act as the table states (`editor.md`, Value line, Keys). A character that
 * AltGr makes, which Windows reports with Ctrl, is the line's.
 */
function lineOwns(event: KeyEventLike): boolean {
  if (event.key === "Escape") return false;
  if (event.getModifierState("AltGraph")) return true;
  return !PAGE_KEYS.some((pageKey) =>
    pageKey.combos.some((combo) => combo.mod && matchesCombo(event, combo)),
  );
}

/**
 * Whether the focused element owns a key: a value line the keys it owns, any other field or a
 * slider every key, and an open editor or menu Delete and Backspace.
 */
export function ownsKeys(event: KeyEventLike): boolean {
  const { target } = event;
  if (!(target instanceof Element)) return false;
  if (target.closest("[data-value-line]") !== null) return lineOwns(event);
  if (target.closest("input, textarea, select, [contenteditable], [role=slider]") !== null) {
    return true;
  }
  return (
    (event.key === "Delete" || event.key === "Backspace") &&
    target.closest('[role="dialog"], [role="menu"]') !== null
  );
}

/** Acts on a key the page owns; false when the table has nothing for it, or nothing to do now. */
export function handlePageKey(event: KeyEventLike): boolean {
  const pageKey = PAGE_KEYS.find((candidate) =>
    candidate.combos.some((combo) => matchesCombo(event, combo)),
  );
  return pageKey !== undefined && pageKey.act();
}

/** The keyboard table, once per page. */
export function usePageKeys(): void {
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || ownsKeys(event)) return;
      if (handlePageKey(event)) event.preventDefault();
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);
}
