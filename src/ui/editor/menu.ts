// The block menu's entries for one connector: the registered statement blocks, and the
// expressions that declare `statement` wrapped in an `expr` statement, grouped by category in menu
// order, each in registration order and as the entries of its `menu` when it declares one, those
// that can't stand at the place (`findPlacementError`) disabled with the reason that the refused
// statement's `requires` gives, then the program's functions a call can name, as calls. Reads
// `shape`, `statement`, `hidden`, `category`, `requires`, `menu`, and the notation of the block
// that `create()` makes, never a type.
import { blockText, t } from "@/i18n/t";
import { findPlacementError } from "@/lang/validate";
import { allStmts, draftText, isExpr } from "@/lang/walk";
import type { Expr, Place, Program, Stmt } from "@/lang/types";
import { getBlockDef, menuBlockDefs, registryKey } from "@/blocks/registry";
import type { BlockDef } from "@/blocks/types";
import { CATEGORIES, type Category } from "@/blocks/categories";
import { joinSpans, notationWithHints, type NotationSpan } from "@/ui/chart/text";
import { functionLabel } from "./explain";
import { choiceLine } from "./caret";
import { callableFunctions, createCall } from "./choices";
import { findFieldValue, parseFieldText, startField, stmtFields } from "./fields";

export type BlockMenuEntry = {
  /**
   * The registry key, `<key>.<name>` for an entry of a block definition's `menu`, or `call:<name>`
   * for a function of the program.
   */
  id: string;
  /** The block's label, or a program function's call as the value list labels it (`double(x)`). */
  label: NotationSpan[];
  /**
   * The notation of the block it inserts, every empty slot written as its hint; absent for a call,
   * whose label it is.
   */
  notation?: NotationSpan[];
  help: string;
  /** Why the block cannot go here; absent when it can. */
  disabled?: string;
  create: () => Stmt;
  /**
   * Where the caret goes in the field that the inserted block opens on (`editor.md`, Block editor):
   * where a choice of the operation it holds puts it (`editor.md`, Block menu), and at the start of
   * a block's field with no text.
   */
  caret: number;
};
export type BlockMenuGroup = { id: Category | "program"; title: string; entries: BlockMenuEntry[] };

/** The groups of the block menu at `place`; empty groups are left out. */
export function menuGroups(program: Program, place: Place): BlockMenuGroup[] {
  const groups: BlockMenuGroup[] = [];
  for (const category of CATEGORIES) {
    const entries = menuBlockDefs(category)
      .filter((def) => def.shape === "stmt" || def.statement)
      .flatMap((def): BlockMenuEntry[] => {
        const own = { name: "", create: () => createStatement(def) };
        return (def.menu ?? [own]).map(({ name, create }) => {
          const part = (text: string) => (name === "" ? text : `${name}.${text}`);
          const entry: BlockMenuEntry = {
            id: name === "" ? def.key : `${def.key}.${name}`,
            label: [{ text: blockText(def.key, part("label")) }],
            notation: notationWithHints(create(), program),
            help: blockText(def.key, part("help")),
            create,
            caret: openingCaret(create()),
          };
          const reason = refusedRequires(program, create(), place);
          if (reason) entry.disabled = t(`menu.requires.${reason}`);
          return entry;
        });
      });
    if (entries.length > 0) {
      groups.push({ id: category, title: t(`menu.category.${category}`), entries });
    }
  }
  const calls = callableFunctions(program).map((fn): BlockMenuEntry => {
    return {
      id: `call:${fn.name}`,
      label: functionLabel(fn),
      help: blockText("call", "help"),
      create: () => createExprStatement(createCall(fn)),
      caret: choiceLine(createCall(fn)).start,
    };
  });
  if (calls.length > 0) groups.push({ id: "program", title: t("menu.program"), entries: calls });
  return groups;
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
  const field = startField(stmt, stmtFields(stmt), null, true);
  const value = field ? findFieldValue(stmt, field) : undefined;
  if (!isExpr(value) || draftText(value) !== undefined) return 0;
  return choiceLine(getBlockDef(registryKey(value)).create() as Expr).start;
}

/**
 * The statement that a block definition's entry inserts: what its `create()` gives, or, for an
 * expression that the menu lists as a statement, an `expr` statement that wraps it.
 */
function createStatement(def: BlockDef): Stmt {
  return def.shape === "stmt" ? (def.create() as Stmt) : createExprStatement(def.create() as Expr);
}

/**
 * An `expr` statement that wraps `expr`, its slot holding the text that a choice of `expr` writes:
 * `greet()`, `.append()` (`editor.md`, Block menu).
 */
function createExprStatement(expr: Expr): Stmt {
  const statement = getBlockDef("expr").create() as Extract<Stmt, { type: "expr" }>;
  return { ...statement, expr: parseFieldText(choiceLine(expr).text, { role: "expr" }) };
}

/** The groups with only the entries whose label or help contains `query`. */
export function searchMenu(groups: BlockMenuGroup[], query: string): BlockMenuGroup[] {
  const q = query.trim().toLowerCase();
  if (q === "") return groups;
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) =>
        [joinSpans(entry.label), entry.help].some((text) => text.toLowerCase().includes(q)),
      ),
    }))
    .filter((group) => group.entries.length > 0);
}
