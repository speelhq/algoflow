// The block editor's editing session: the field that has the keyboard, its text and selection,
// the value the field holds, the list's highlight, and whether the list shows every entry.
// Every change is a pure transition from one session to the next, returning the values it
// writes.
import type { Stmt } from "@/lang/types";
import type { EditorStart } from "@/store/editor";
import { findVariableName } from "@/lang/walk";
import { choose, wordAt, type TextLine } from "./caret";
import { stepRow } from "./highlight";
import type { LineContext, Row } from "./choices";
import type { ValueList } from "./valueList";
import {
  fieldDraft,
  fieldText,
  parseFieldValue,
  findFieldValue,
  isSameField,
  stmtFields,
  type Field,
  type FieldValue,
} from "./fields";

export type Session = {
  focus: Field | null;
  /** The focused field's text, as the learner typed it, and its selection. */
  line: TextLine | null;
  /**
   * The value the focused field holds: as it opened, or as its text last wrote it; null while an
   * optional slot holds none.
   */
  fieldValue: FieldValue | null;
  highlight: number | null;
  all: boolean;
};

/** A value written into a field, or null to take an optional slot's value out. */
export type Edit = { field: Field; value: FieldValue | null };

/** A transition's result: the next session and the values it writes, in order. */
export type Transition = { session: Session; edits: Edit[] };

/** A transition to `session` that writes no value. */
const withoutEdits = (session: Session): Transition => ({ session, edits: [] });

/** Whether a field holds a value: no draft. */
const isValue = (fieldValue: FieldValue | null) =>
  fieldValue !== null && fieldDraft(fieldValue) === undefined;

/** Two values alike apart from their node ids. */
function isSameValue(a: FieldValue | null, b: FieldValue | null): boolean {
  const toJsonWithoutIds = (value: FieldValue | null) =>
    JSON.stringify(value, (key, v) => (key === "id" ? 0 : v));
  return toJsonWithoutIds(a) === toJsonWithoutIds(b);
}

/**
 * How a field opens on `value` (`editor.md`, Value line, Selected text): in a block that the block
 * menu has just inserted, with the caret where `start` puts it; a draft with the caret at the end of
 * its text; any other value with its text selected.
 */
function openedLine(value: FieldValue | null, start: EditorStart): TextLine {
  const text = fieldText(value);
  if (start !== null && "insertedCaret" in start) {
    const at = Math.min(start.insertedCaret, text.length);
    return { text, start: at, end: at };
  }
  const draft = fieldDraft(value) !== undefined;
  return { text, start: draft ? text.length : 0, end: text.length };
}

/** The session while no field has the keyboard: the editor itself or another control has it. */
export const NO_FIELD: Session = {
  focus: null,
  line: null,
  fieldValue: null,
  highlight: null,
  all: false,
};

/** A session on `field` of `stmt`, its line opened as `line` gives, or none. */
function sessionOn(
  stmt: Stmt,
  field: Field | null,
  line: (value: FieldValue | null) => TextLine,
): Session {
  if (!field) return NO_FIELD;
  const value = findFieldValue(stmt, field) ?? null;
  return { ...NO_FIELD, focus: field, line: line(value), fieldValue: value };
}

/**
 * The session an editor that opens on `start` begins with, on `field` (`startField()`): in a block
 * the block menu has just inserted, with the caret where `start` puts it.
 */
export function openSession(stmt: Stmt, field: Field | null, start: EditorStart): Session {
  return sessionOn(stmt, field, (value) => openedLine(value, start));
}

/**
 * How the keyboard enters a field: by Tab, its line opens as a field opens; by ← or →, with the
 * caret at the end or the start of its text; by a click, with the selection the click made.
 */
export type Entry = "tab" | "end" | "start" | { start: number; end: number };

/** The keyboard moves to `field`, or leaves every field, its line opened as `how` says. */
export function enterField(stmt: Stmt, field: Field | null, how: Entry): Session {
  return sessionOn(stmt, field, (value) => {
    if (how === "tab") return openedLine(value, null);
    const text = fieldText(value);
    if (how === "start") return { text, start: 0, end: 0 };
    if (how === "end") return { text, start: text.length, end: text.length };
    return { text, ...how };
  });
}

/**
 * The session over `stmt` as it is now: a value changed elsewhere (an undo) reopens the line, and
 * a field that the lines no longer have, because an edit, an undo, or a redo changed the lines
 * the statement shows, leaves no field with the keyboard (`editor.md`, Block editor).
 */
export function followStatement(session: Session, stmt: Stmt): Session {
  const { focus, fieldValue } = session;
  if (!focus) return session;
  if (!stmtFields(stmt).some((field) => isSameField(field, focus))) return NO_FIELD;
  const value = findFieldValue(stmt, focus) ?? null;
  if (isSameValue(value, fieldValue)) return session;
  const text = fieldText(value);
  return { ...session, line: { text, start: text.length, end: text.length }, fieldValue: value };
}

/**
 * The field's text changes, and writes its value once an input method's composition ends
 * (`editor.md`, Value line, Keys).
 */
export function changeText(session: Session, typed: TextLine, composing: boolean): Transition {
  const { focus, fieldValue } = session;
  if (!focus) return withoutEdits(session);
  const next: Session = { ...session, line: typed, highlight: null };
  if (composing) return withoutEdits(next);
  const value = parseFieldValue(typed.text, focus);
  if (isSameValue(value, fieldValue)) return withoutEdits(next);
  return { session: { ...next, fieldValue: value }, edits: [{ field: focus, value }] };
}

/** The caret moves, or the selection changes, as the field reports it. */
export function selectText(session: Session, start: number, end: number): Session {
  const { line } = session;
  if (!line || (line.start === start && line.end === end)) return session;
  return { ...session, line: { ...line, start, end } };
}

/** The word being typed at the caret, or "" with no field focused. */
export function sessionWord(session: Session): string {
  return session.line ? wordAt(session.line).text : "";
}

/** The highlight shown in a list of `count` rows: the one moved to, else the first match of a word. */
export function shownHighlight(session: Session, count: number): number | null {
  const { highlight } = session;
  if (highlight !== null && highlight < count) return highlight;
  return sessionWord(session) !== "" && count > 0 ? 0 : null;
}

/** A row of the list highlighted by the pointer. */
export function highlightRow(session: Session, index: number): Session {
  return { ...session, highlight: index };
}

/** ↓ or ↑ in a list of `count` rows, from the highlight shown (`stepRow`). */
export function stepHighlight(
  session: Session,
  count: number,
  shown: number | null,
  step: 1 | -1,
): Session {
  const next = stepRow(count, shown, step);
  return next === null ? session : { ...session, highlight: next };
}

/** What a key in a value line leaves to the editor: closing it, or the field beside, entered so. */
export type After = "close" | { go: 1 | -1; entry: Extract<Entry, string> };

/** A key pressed in the focused value line; `taken` is false when the field keeps it. */
export type KeyTransition = Transition & { taken: boolean; after?: After };

const takeKey = (transition: Transition, after?: After): KeyTransition =>
  after === undefined ? { ...transition, taken: true } : { ...transition, taken: true, after };

/** Whether a field holds a variable alone. */
const isVariable = (fieldValue: FieldValue | null) =>
  fieldValue !== null && !Array.isArray(fieldValue) && findVariableName(fieldValue) !== undefined;

/**
 * A row chosen by Enter or a click writes its text at the caret (`editor.md`, Value list,
 * Choosing). A choice that leaves a target in a target's line, or a variable in a receiver's,
 * moves on to the next field (`editor.md`, Targets; Receivers).
 */
export function pickRow(session: Session, row: Row, ctx: LineContext): KeyTransition {
  const { line } = session;
  const chosen = line ? choose(line, row, ctx.kinds) : undefined;
  if (!chosen) return takeKey(withoutEdits(session));
  const changed = changeText(session, chosen, false);
  const { fieldValue } = changed.session;
  const target = session.focus?.role === "target" && isValue(fieldValue);
  const receiver = ctx.receiver !== null && isVariable(fieldValue);
  return takeKey(changed, target || receiver ? { go: 1, entry: "tab" } : undefined);
}

/**
 * A key the focused value line acts on, which a text field doesn't: ↑ and ↓ move the list's
 * highlight, Enter chooses the highlighted row or else closes the editor, and ← at the start of
 * the text and → at its end, with no text selected, move to the end of the previous field and the
 * start of the next while `moves` says the lines have one (`editor.md`, Value list; Value line,
 * Keys). `list` is the value list shown under the line, whose last row may be `Show all`, and
 * every other key is the field's, Tab included, which the editor moves round its controls
 * (`focus.ts`).
 */
export function valueKey(
  session: Session,
  key: { key: string; shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean },
  list: Pick<ValueList, "rows" | "offersAll">,
  ctx: LineContext,
  moves: (step: 1 | -1) => boolean,
): KeyTransition {
  const { line } = session;
  const { rows } = list;
  const count = listCount(list);
  const left: KeyTransition = { ...withoutEdits(session), taken: false };
  // A key with Ctrl or Cmd is the page's or the text field's (`editor.md`, Value line, Keys).
  if (!line || key.ctrlKey || key.metaKey) return left;
  const shown = shownHighlight(session, count);
  switch (key.key) {
    case "ArrowDown":
    case "ArrowUp":
      if (count === 0) return left;
      return takeKey(
        withoutEdits(stepHighlight(session, count, shown, key.key === "ArrowDown" ? 1 : -1)),
      );
    case "Enter": {
      if (list.offersAll && shown === rows.length) return takeKey(withoutEdits(showAll(session)));
      const row = shown === null ? undefined : rows[shown];
      return row ? pickRow(session, row, ctx) : takeKey(withoutEdits(session), "close");
    }
    case "ArrowLeft":
    case "ArrowRight": {
      const step = key.key === "ArrowLeft" ? -1 : 1;
      const edge = step < 0 ? 0 : line.text.length;
      const atEdge = line.start === edge && line.end === edge;
      // With Shift or Alt, they select or move by word, as in a text field.
      if (key.shiftKey || key.altKey || !atEdge || !moves(step)) return left;
      return takeKey(withoutEdits(session), { go: step, entry: step < 0 ? "end" : "start" });
    }
    default:
      return left;
  }
}

/** The value list shows every entry, with no row highlighted. */
export function showAll(session: Session): Session {
  return { ...session, all: true, highlight: null };
}

/** The rows the highlight moves over: the list's rows, and `Show all` when it ends the list. */
export function listCount(list: Pick<ValueList, "rows" | "offersAll">): number {
  return list.rows.length + (list.offersAll ? 1 : 0);
}
