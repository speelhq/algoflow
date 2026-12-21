// The lines of a statement in the block editor and their fields: each part that a placeholder of
// the lines names, a value, a target, or a list of values, edited as one text, in the lines'
// reading order. The lines are those of the block that the statement shows, which follows the
// statement as it stands (`blocks.md`, Methods).
import { blockText, t } from "@/i18n/t";
import { parseSlotText } from "@/lang/drafts";
import { EditError, removeExpr, setExpr } from "@/lang/edit";
import { blocksById } from "@/lang/scope";
import type { Expr, Kind, NodeId, Program, Stmt } from "@/lang/types";
import {
  draftText,
  isExpr,
  labeledBlock,
  partValue,
  shownBlock,
  stmtParts,
  type ExprRole,
  type Part,
} from "@/lang/walk";
import {
  createDraft,
  createEmptyDraft,
  getEditorLines,
  isNamedSlot,
  registryKey,
  findSlot,
  notationTokens,
  type NotationToken,
  type Slot,
} from "@/blocks/registry";
import { unparse } from "@/python/emit";
import type { EditorStart } from "@/store/editor";
import { placeholderHint, SEPARATOR } from "@/ui/chart/text";

/**
 * One field of the lines: a part of a statement, edited as one text (`editor.md`, Block editor),
 * named by its placeholder; its role says how its text is read; `optional` as its slot declares
 * it, which then holds no value while the field has no text.
 */
export type Field = { name: string; role: ExprRole; optional?: true };

/** What a field holds: a value or a target, or the items of an `exprs` slot. */
export type FieldValue = Expr | Expr[];

export const isSameField = (a: Field | null, b: Field | null) =>
  a !== null && b !== null && a.name === b.name;

/** The part of `stmt` as it stands that a field edits; none once an edit took the field away. */
function findPart(stmt: Stmt, field: Field): Part | undefined {
  return stmtParts(stmt).find((part) => part.name === field.name);
}

/**
 * The field `step` on from `field` in the lines' reading order, which Tab and Shift+Tab move
 * to (`editor.md`, Block editor), or undefined past either end.
 */
export function fieldBeside(
  fields: readonly Field[],
  field: Field,
  step: 1 | -1,
): Field | undefined {
  const at = fields.findIndex((each) => isSameField(each, field));
  return at < 0 ? undefined : fields[at + step];
}

/** The target slot a field edits, which its line keeps a target in (`editor.md`, Targets). */
export function targetSlot(
  stmt: Stmt,
  field: Field,
): Extract<Slot, { role: "target" }> | undefined {
  const slot = findPart(stmt, field)?.slot;
  return slot?.role === "target" ? slot : undefined;
}

/**
 * The kind that a field's slot declares when it is a receiver, whose line offers the variables
 * that can take the method (`editor.md`, Receivers).
 */
export function receiverKind(stmt: Stmt, field: Field): Kind | undefined {
  const part = findPart(stmt, field);
  return part?.index === undefined && part?.slot.role === "expr" ? part.slot.kind : undefined;
}

/** A line the editor shows: its notation's tokens. */
export type EditedLine = { tokens: { token: NotationToken; drawn: boolean }[] };

/**
 * The lines the editor shows below the caption line: those of the block that the statement shows
 * (`blocks.md`, Editor lines; Methods). `drawn` marks a slot drawn as its value rather than as a
 * field: one whose variable the application names (`editor.md`, Block editor).
 */
export function editedLines(stmt: Stmt): EditedLine[] {
  const holder = shownBlock(stmt);
  return getEditorLines(holder).map((line) => ({
    tokens: notationTokens(line).map((token) => {
      const slot = "placeholder" in token ? findSlot(holder, token.placeholder) : undefined;
      return { token, drawn: slot !== undefined && isNamedSlot(slot) };
    }),
  }));
}

/** Whether a part is a slot that may hold no value, as its block definition declares it. */
const isOptionalPart = ({ slot, index }: Part) =>
  index === undefined && slot.role === "expr" && slot.optional === true;

/**
 * The fields of the lines, in their reading order: each part but a slot drawn as its value, an
 * optional slot's whether it holds a value or not (`editor.md`, Block editor).
 */
export function stmtFields(stmt: Stmt): Field[] {
  return stmtParts(stmt).flatMap((part): Field[] => {
    const { name, slot, role } = part;
    if (isNamedSlot(slot)) return [];
    return [isOptionalPart(part) ? { name, role, optional: true } : { name, role }];
  });
}

/**
 * A field's accessible name: the label that the statement shows and the name of the field's slot
 * or parameter (`Store a value in a variable, value`; `blocks.md`, Methods).
 */
export function fieldLabel(stmt: Stmt, field: Field): string {
  const holder = findPart(stmt, field)?.holder ?? stmt;
  return t("editor.fieldName", {
    label: blockText(registryKey(labeledBlock(stmt)), "label"),
    slot: blockText(registryKey(holder), `slot.${field.name}`),
  });
}

/** A field's text on one line: a line break becomes a space (`language.md`, Captions). */
export function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, " ");
}

/**
 * The text a field shows for its value: a draft's text as typed, or the value as the emitter
 * writes it, an `exprs` slot's items separated by commas, and no text for an optional slot's no
 * value (`editor.md`, Value line).
 */
export function fieldText(value: FieldValue | null): string {
  if (value === null) return "";
  if (Array.isArray(value)) return value.map(fieldText).join(SEPARATOR);
  return draftText(value) ?? unparse(value);
}

/** The draft a field holds: its value, or the only item of an `exprs` slot, when it is one. */
export function fieldDraft(value: FieldValue | null): Expr | undefined {
  if (value === null) return undefined;
  return (Array.isArray(value) ? value : [value]).find((each) => draftText(each) !== undefined);
}

/**
 * The value that a field's text writes in a slot of `role` (`editor.md`, Value line): the value it
 * parses as, which a target's line keeps only when it is a target, or else the text as a draft. An
 * `exprs` slot's text parses as values separated by commas, and it holds the draft as its only
 * item (`language.md`, Expressions, Drafts). No text is an empty slot, or no item.
 */
export function parseFieldText(text: string, role: "exprs"): Expr[];
export function parseFieldText(text: string, role: "expr" | "target"): Expr;
export function parseFieldText(text: string, role: ExprRole): FieldValue;
export function parseFieldText(text: string, role: ExprRole): FieldValue {
  const read = parseSlotText(role, text);
  if (role === "exprs") {
    return "value" in read && Array.isArray(read.value) ? read.value : [createDraft(text)];
  }
  if (text === "") return createEmptyDraft();
  return "value" in read && !Array.isArray(read.value) ? read.value : createDraft(text);
}

/**
 * The value that a field's text writes (`parseFieldText`), or null, no value, for an optional
 * slot's field with no text (`editor.md`, Block editor).
 */
export function parseFieldValue(text: string, field: Field): FieldValue | null {
  return field.optional && text === "" ? null : parseFieldText(text, field.role);
}

/** The word an optional slot's field shows while it has no text, the same in every locale. */
const OPTIONAL = "optional";

/**
 * What a field shows while it has no text: its part's hint, or `optional` for an optional slot
 * (`editor.md`, Value line, Empty slots; `blocks.md`, Notation, Drawing).
 */
export function fieldHint(stmt: Stmt, field: Field): string {
  const part = findPart(stmt, field);
  return part && isOptionalPart(part) ? OPTIONAL : placeholderHint(shownBlock(stmt), field.name);
}

/** What a field holds, or undefined while an optional slot holds no value. */
export function findFieldValue(stmt: Stmt, field: Field): FieldValue | undefined {
  const part = findPart(stmt, field);
  return part && partValue(part);
}

/**
 * `program` with `value` written into the part that `field` edits in statement `id`: a slot, or
 * the argument at a parameter's place, whose call keeps its other arguments; null takes an
 * optional slot's value out (`editor.md`, Block editor).
 */
export function writeField(
  program: Program,
  id: NodeId,
  field: Field,
  value: FieldValue | null,
): Program {
  const stmt = blocksById(program).get(id) as Stmt | undefined;
  const part = stmt && findPart(stmt, field);
  if (!part) throw new EditError(`statement ${id} has no field ${field.name}`);
  const { holder, slot, index } = part;
  if (index === undefined) {
    return value === null
      ? removeExpr(program, holder.id, slot.name)
      : setExpr(program, holder.id, slot.name, value);
  }
  const args = (holder as unknown as Record<string, unknown>)[slot.name];
  if (value === null || Array.isArray(value) || !Array.isArray(args)) {
    throw new EditError(`argument ${field.name} of ${holder.id} takes one value`);
  }
  return setExpr(
    program,
    holder.id,
    slot.name,
    args.filter(isExpr).map((arg, i) => (i === index ? value : arg)),
  );
}

/** The first field of `stmt` that holds a draft. */
function findDraftField(stmt: Stmt, fields: readonly Field[]): Field | undefined {
  return fields.find((field) => {
    const value = findFieldValue(stmt, field);
    return value !== undefined && fieldDraft(value) !== undefined;
  });
}

/**
 * The field that a block the block menu has just inserted opens on (`editor.md`, Block editor):
 * its first field that holds a draft, else its first field.
 */
export function findInsertedField(stmt: Stmt, fields: readonly Field[]): Field | undefined {
  return findDraftField(stmt, fields) ?? fields[0];
}

/**
 * The field that takes the keyboard when the editor opens on `start` (`editor.md`, Block editor):
 * the slot clicked on the chart node; the field a block the block menu has just inserted opens on;
 * else the first field that holds a draft; else none.
 */
export function startField(stmt: Stmt, fields: readonly Field[], start: EditorStart): Field | null {
  if (start === null) return findDraftField(stmt, fields) ?? null;
  if ("slot" in start) return fields.find((field) => field.name === start.slot) ?? null;
  return findInsertedField(stmt, fields) ?? null;
}
