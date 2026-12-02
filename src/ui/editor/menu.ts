// The block menu's entries for one connector: the registered statement blocks
// grouped by category in menu order, each in registration order and as the entries of its `menu`
// when it declares one, those whose `requires`
// the place does not meet disabled with the reason, then the program's functions a call can
// name, as calls. Reads `shape`, `hidden`, `category`, `requires`, `menu`, and the notation of
// the block that `create()` makes, never a type.
import { blockText, t } from "@/i18n/t";
import { placeContext } from "@/lang/scope";
import { draftText, isExpr } from "@/lang/walk";
import type { Expr, Place, Program, Stmt } from "@/lang/types";
import { getBlockDef, menuBlockDefs, registryKey } from "@/blocks/registry";
import { CATEGORIES, type Category } from "@/blocks/categories";
import { joinSpans, notationWithHints, type NotationSpan } from "@/ui/chart/text";
import { functionLabel } from "./explain";
import { choiceLine, type TextLine } from "./caret";
import { callableFunctions, createCall, type LineFunction } from "./choices";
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
  const here = placeContext(program, place);
  const groups: BlockMenuGroup[] = [];
  for (const category of CATEGORIES) {
    const entries = menuBlockDefs(category)
      .filter((def) => def.shape === "stmt")
      .flatMap((def): BlockMenuEntry[] => {
        const missing =
          (def.requires === "loop" && !here.loop) || (def.requires === "function" && !here.fn);
        const own = { name: "", create: () => def.create() as Stmt };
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
          if (missing && def.requires) entry.disabled = t(`menu.requires.${def.requires}`);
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
      create: () => createCallStatement(fn),
      caret: callText(fn).start,
    };
  });
  if (calls.length > 0) groups.push({ id: "program", title: t("menu.program"), entries: calls });
  return groups;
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

/** The text that a choice of a call of `fn` writes, and its caret: `greet()`. */
function callText(fn: LineFunction): TextLine {
  return choiceLine(createCall(fn));
}

/** A statement calling `fn`, its slot holding the text a choice of the call writes. */
function createCallStatement(fn: LineFunction): Stmt {
  const statement = getBlockDef("expr").create() as Extract<Stmt, { type: "expr" }>;
  return { ...statement, expr: parseFieldText(callText(fn).text, "expr") };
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
