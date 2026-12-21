// The block menu's entries for one connector: the registered statement blocks, a method that
// declares `statement` among them as an `expr` statement that wraps it, grouped by category in
// menu order, each in registration order and as the entries of its `menu` when it declares one,
// those that can't stand at the place (`findPlacementError`) disabled with the reason that the
// refused statement's `requires` gives, and under `Your functions` after them the program's
// functions a call can name, as calls. Reads `shape`, `statement`, `hidden`, `category`,
// `requires`, `menu`, and the line or the notation of the block that `create()` makes, never a
// type.
import { blockText, t } from "@/i18n/t";
import { findPlacementError } from "@/lang/validate";
import { allStmts, draftText, isExpr, shownBlock } from "@/lang/walk";
import type { Expr, Place, Program, Stmt } from "@/lang/types";
import {
  blockNotation,
  getBlockDef,
  getEditorLines,
  menuBlockDefs,
  registryKey,
} from "@/blocks/registry";
import type { BlockDef } from "@/blocks/types";
import { CATEGORIES, type Category } from "@/blocks/categories";
import { joinSpans, templateWithHints, type NotationSpan } from "@/ui/chart/text";
import { functionLabel } from "./explain";
import { choiceLine, type TextLine } from "./caret";
import { callableFunctions, createCall, type LineFunction } from "./choices";
import { findFieldValue, findInsertedField, parseFieldText, stmtFields } from "./fields";
import { stepRow } from "./highlight";

export type BlockMenuEntry = {
  /**
   * The registry key, `<key>.<name>` for an entry of a block definition's `menu`, or `call:<name>`
   * for a function of the program.
   */
  id: string;
  /**
   * What its row writes: the line of the block it inserts, every empty slot written as its hint,
   * or a program function's call as the value list writes it (`double(x)`).
   */
  line: NotationSpan[];
  /** The block's label, on the row's right; absent for a call, which its line alone names. */
  label?: string;
  help: string;
  /** Why the block cannot go here, which the row writes in place of its label; absent when it can. */
  disabled?: string;
  create: () => Stmt;
  /**
   * Where the caret goes in the field that the inserted block opens on (`editor.md`, Block editor):
   * where a choice of the operation it holds puts it (`editor.md`, Block menu), and at the start of
   * a block's field with no text.
   */
  caret: number;
};
export type BlockMenuGroup = { id: Category; title: string; entries: BlockMenuEntry[] };

/** The groups of the block menu at `place`; empty groups are left out. */
export function menuGroups(program: Program, place: Place): BlockMenuGroup[] {
  return CATEGORIES.flatMap((category) => {
    const entries = [
      ...statementEntries(category, program, place),
      // The program's own functions follow `return` (`editor.md`, Block menu).
      ...(category === "functions" ? callEntries(program) : []),
    ];
    return entries.length > 0
      ? [{ id: category, title: t(`menu.category.${category}`), entries }]
      : [];
  });
}

/** The entries of the statements of `category`, a statement that can't stand at `place` disabled. */
function statementEntries(category: Category, program: Program, place: Place): BlockMenuEntry[] {
  return menuBlockDefs(category)
    .filter((def) => def.shape === "stmt" || def.statement)
    .flatMap((def): BlockMenuEntry[] => {
      const own = { name: "", create: () => createStatement(def) };
      return (def.menu ?? [own]).map(({ name, create }) => {
        const part = (text: string) => (name === "" ? text : `${name}.${text}`);
        const entry: BlockMenuEntry = {
          id: name === "" ? def.key : `${def.key}.${name}`,
          line: rowSpans(create(), program),
          label: blockText(def.key, part("label")),
          help: blockText(def.key, part("help")),
          create,
          caret: openingCaret(create()),
        };
        const reason = refusedRequires(program, create(), place);
        if (reason) entry.disabled = t(`menu.requires.${reason}`);
        return entry;
      });
    });
}

/** The entries of the program's functions that a call can name, each inserting a call. */
function callEntries(program: Program): BlockMenuEntry[] {
  return callableFunctions(program).map((fn) => ({
    id: `call:${fn.name}`,
    line: functionLabel(fn),
    help: blockText("call", "help"),
    create: () => createCallStatement(fn),
    caret: callText(fn).start,
  }));
}

/**
 * The statement that an entry of `def` inserts: the block that `create()` gives, or for a method,
 * an `expr` statement that wraps it (`blocks.md`, Methods).
 */
function createStatement(def: BlockDef): Stmt {
  const block = def.create();
  return def.shape === "stmt" ? (block as Stmt) : wrapInStatement(block as Expr);
}

/** An `expr` statement that wraps `expr`, as a method statement and a call do. */
function wrapInStatement(expr: Expr): Stmt {
  return { ...(getBlockDef("expr").create() as Extract<Stmt, { type: "expr" }>), expr };
}

/**
 * What an entry's row writes: the line that the block it inserts shows, each empty slot as its
 * hint, or the notation of a statement with no line, which is its keyword alone (`editor.md`, Block
 * menu).
 */
function rowSpans(stmt: Stmt, program: Program): NotationSpan[] {
  const shown = shownBlock(stmt);
  return templateWithHints(getEditorLines(shown)[0] ?? blockNotation(shown), stmt, program);
}

/**
 * What the statement that can't stand at `place`, `stmt` or one inside it, requires
 * (`findPlacementError`); undefined when every one can stand there.
 */
function refusedRequires(program: Program, stmt: Stmt, place: Place): BlockDef["requires"] {
  const refused = findPlacementError(program, [stmt], place);
  const held = refused && [...allStmts([stmt])].find((each) => each.id === refused.nodeId);
  return held && getBlockDef(registryKey(held)).requires;
}

/**
 * Where the caret goes in the field that a block the menu inserts opens on: where a choice of the
 * operation the field holds puts it, as inside `range()` of a count loop, and at the start of a
 * field that holds a draft (`editor.md`, Block menu).
 */
function openingCaret(stmt: Stmt): number {
  const field = findInsertedField(stmt, stmtFields(stmt));
  const value = field ? findFieldValue(stmt, field) : undefined;
  if (!isExpr(value) || draftText(value) !== undefined) return 0;
  return choiceLine(getBlockDef(registryKey(value)).create() as Expr).start;
}

/** The text that a choice of a call of `fn` writes, and its caret: `greet()`. */
function callText(fn: LineFunction): TextLine {
  return choiceLine(createCall(fn));
}

/** A statement calling `fn`, its slot holding the text a choice of the call writes. */
function createCallStatement(fn: LineFunction): Stmt {
  return wrapInStatement(parseFieldText(callText(fn).text, "expr"));
}

/**
 * The groups with only the entries whose line, label, or help contains `query`: the line as the
 * entry's row writes it, because a problem's hint names a block by its keyword, such as `if`,
 * which no label or help holds (`editor.md`, Block menu).
 */
export function searchMenu(groups: BlockMenuGroup[], query: string): BlockMenuGroup[] {
  const q = query.trim().toLowerCase();
  if (q === "") return groups;
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) =>
        [joinSpans(entry.line), entry.label ?? "", entry.help].some((text) =>
          text.toLowerCase().includes(q),
        ),
      ),
    }))
    .filter((group) => group.entries.length > 0);
}

/** The block menu's search, and the entry that the pointer or ↑ and ↓ moved the highlight to. */
export type MenuState = { query: string; moved: number | null };

/** A key pressed in the search; `taken` is false when the search field keeps it. */
export type MenuKey = { state: MenuState; chosen?: BlockMenuEntry; taken: boolean };

/** Whether a word is typed in the search. */
export function isTyped(state: MenuState): boolean {
  return state.query.trim() !== "";
}

/**
 * The index of the highlighted entry among `entries`, the shown groups' entries in order: the one
 * moved to, else, while a word is typed, the first that isn't disabled (`editor.md`, Block menu).
 */
export function menuHighlight(state: MenuState, entries: readonly BlockMenuEntry[]): number | null {
  if (state.moved !== null && state.moved < entries.length) return state.moved;
  if (!isTyped(state)) return null;
  const first = entries.findIndex((entry) => entry.disabled === undefined);
  return first < 0 ? null : first;
}

/**
 * A key the search acts on, which a text field doesn't: ↑ and ↓ move the highlight over every
 * entry, a disabled one included, and Enter chooses the highlighted entry unless it is disabled
 * (`editor.md`, Block menu). A key with Ctrl or Cmd is the field's, as in a value line.
 */
export function menuKey(
  state: MenuState,
  key: { key: string; ctrlKey: boolean; metaKey: boolean },
  entries: readonly BlockMenuEntry[],
): MenuKey {
  const left: MenuKey = { state, taken: false };
  if (key.ctrlKey || key.metaKey) return left;
  const shown = menuHighlight(state, entries);
  switch (key.key) {
    case "ArrowDown":
    case "ArrowUp": {
      const moved = stepRow(entries.length, shown, key.key === "ArrowDown" ? 1 : -1);
      return moved === null ? left : { state: { ...state, moved }, taken: true };
    }
    case "Enter": {
      const entry = shown === null ? undefined : entries[shown];
      if (!entry) return left;
      return entry.disabled === undefined
        ? { state, chosen: entry, taken: true }
        : { state, taken: true };
    }
    default:
      return left;
  }
}
