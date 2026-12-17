// The lines of a statement in the block editor and their fields: each value, target, or values
// slot, or each part of the method that a method statement wraps, edited as one text, in the
// lines' reading order.
import { blockText, t } from "@/i18n/t";
import { parseSlotText } from "@/lang/drafts";
import type { Block, Expr, Kind, Stmt } from "@/lang/types";
import { draftText, findPart, isExpr, findPartValue, type ExprRole } from "@/lang/walk";
import {
  createDraft,
  createEmptyDraft,
  getEditorLines,
  getShownKey,
  isNamedSlot,
  registryKey,
  findSlot,
  type Slot,
} from "@/blocks/registry";
import { unparse } from "@/python/emit";
import { notationTokens, SEPARATOR, slotHint, type NotationToken } from "@/ui/chart/text";

/**
 * One field of the lines, edited as one text (`editor.md`, Block editor): a slot of a statement, or
 * a part of the method it wraps, its receiver or a parameter, which `slot` names as the lines'
 * placeholder does. Its role says how its text is read; `optional` as its slot or parameter
 * declares it, which then holds no value while the field has no text.
 *
 * The functions below take the block whose lines the editor shows (`getLinesBlock`): the statement,
 * or the method it wraps.
 */
export type Field = { slot: string; role: ExprRole; optional?: true };

/** What a field holds: a value or a target, or the items of an `exprs` slot. */
export type FieldValue = Expr | Expr[];

/**
 * Two fields alike in their slot, role, and optional: an undo can show other lines with a field of
 * the same name that reads its text otherwise.
 */
export const isSameField = (a: Field | null, b: Field | null) =>
  a !== null && b !== null && a.slot === b.slot && a.role === b.role && a.optional === b.optional;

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
  block: Block,
  field: Field,
): Extract<Slot, { role: "target" }> | undefined {
  const slot = findSlot(block, field.slot);
  return slot?.role === "target" ? slot : undefined;
}

/**
 * The kind that a receiver's field takes, which its value list offers (`editor.md`, Value list,
 * Receivers), or undefined for a field that is no receiver.
 */
export function findReceiverKind(block: Block, field: Field): Kind | undefined {
  const slot = findSlot(block, field.slot);
  return slot?.role === "expr" ? slot.kind : undefined;
}

/** A line the editor shows: its notation's tokens. */
export type EditedLine = { tokens: { token: NotationToken; drawn: boolean }[] };

/**
 * The lines the editor shows below the caption line, as `block`'s definition declares them
 * (`blocks.md`, Editor lines). `drawn` marks a slot drawn as its value rather than as a field: one
 * whose variable the application names (`editor.md`, Block editor).
 */
export function editedLines(block: Block): EditedLine[] {
  return getEditorLines(block).map((line) => ({
    tokens: notationTokens(line).map((token) => {
      const slot = "placeholder" in token ? findSlot(block, token.placeholder) : undefined;
      return { token, drawn: slot !== undefined && isNamedSlot(slot) };
    }),
  }));
}

/**
 * The fields of the lines, in their reading order, an optional slot's whether it holds a value or
 * not (`editor.md`, Block editor).
 */
export function lineFields(block: Block): Field[] {
  return editedLines(block).flatMap(({ tokens }) =>
    tokens.flatMap(({ token, drawn }): Field[] => {
      if ("text" in token || drawn) return [];
      const part = findPart(block, token.placeholder);
      return part ? [{ slot: token.placeholder, ...part }] : [];
    }),
  );
}

/**
 * A field's accessible name: the label that the statement shows and the name of the field's slot
 * or parameter in `block`, whose lines the editor shows (`Assign, value`; `blocks.md`, Methods).
 */
export function fieldLabel(stmt: Stmt, block: Block, field: Field): string {
  return t("editor.fieldName", {
    label: blockText(getShownKey(stmt), "label"),
    slot: blockText(registryKey(block), `slot.${field.slot}`),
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
 * What a field shows while it has no text: its slot's hint, or `optional` for an optional slot
 * (`editor.md`, Value line, Empty slots).
 */
export function fieldHint(block: Block, field: Field): string {
  return field.optional ? OPTIONAL : slotHint(block, field.slot);
}

/** What a field holds, or undefined while an optional slot holds no value. */
export function findFieldValue(block: Block, field: Field): FieldValue | undefined {
  const value = findPartValue(block, field.slot);
  if (field.role === "exprs") return Array.isArray(value) ? value.filter(isExpr) : undefined;
  return isExpr(value) ? value : undefined;
}

/**
 * The field that takes the keyboard when the editor opens (`editor.md`, Block editor): the slot
 * clicked on the chart node; else the first field that holds a draft; else, in a block that the
 * block menu has just inserted, its first field; else none.
 */
export function startField(
  block: Block,
  fields: readonly Field[],
  clicked: string | null,
  inserted: boolean,
): Field | null {
  if (clicked !== null) return fields.find((field) => field.slot === clicked) ?? null;
  const draft = fields.find((field) => {
    const value = findFieldValue(block, field);
    return value !== undefined && fieldDraft(value) !== undefined;
  });
  return draft ?? (inserted ? (fields[0] ?? null) : null);
}
