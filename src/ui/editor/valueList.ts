// The list under the editor's focused field: the value list of its value line, as drawn.
import { t } from "@/i18n/t";
import type { Kinds } from "@/lang/kinds";
import type { Name } from "@/lang/types";
import type { ListItem, ListSection } from "./EditorList";
import { functionLabel, kindName } from "./explain";
import { listRows, type LineContext, type ListGroup, type Row } from "./choices";
import {
  caretOffersAll,
  caretSections,
  readCaret,
  rowForm,
  type CaretPlace,
  type TextLine,
} from "./caret";
import type { Session } from "./session";

/** A variable's kind as the lists name it. */
function variableKind(kinds: Kinds, name: Name): string | undefined {
  const kind = kinds.get(name);
  return kind && kindName(kind);
}

/** Where the list reads its rows: a value is expected, or after a value. */
type ListPlace = Extract<CaretPlace, { place: "expected" | "after" }>;

function rowItem(
  row: Row,
  index: number,
  kinds: Kinds,
  line: TextLine,
  place: ListPlace,
): ListItem {
  switch (row.type) {
    case "variable":
      return {
        key: `v:${row.name}:${index}`,
        label: [{ text: row.name, variable: true }],
        code: true,
        note: variableKind(kinds, row.name),
      };
    case "new":
      return {
        key: `new:${row.name}`,
        label: [{ text: row.name, variable: true }],
        code: true,
        lead: t("editor.newVariable"),
      };
    case "entry":
      return {
        key: `e:${row.entry.id}`,
        label: rowForm(line, place, row),
        code: true,
        note: row.entry.label,
      };
    case "function":
      return { key: `f:${row.fn.name}`, label: functionLabel(row.fn), code: true };
    case "parentheses":
      return {
        key: "parentheses",
        label: rowForm(line, place, row),
        code: true,
        note: t("editor.parentheses.label"),
      };
  }
}

/**
 * The focused value line's list: its rows, its sections as drawn, and whether `Show all` follows
 * them as its last row (`editor.md`, Value list).
 */
export type ValueList = { rows: Row[]; sections: ListSection[]; offersAll: boolean };

/** The focused value line's list. */
export function valueList(session: Session, ctx: LineContext): ValueList {
  const { line } = session;
  const none: ValueList = { rows: [], sections: [], offersAll: false };
  if (!line) return none;
  const place = readCaret(line, ctx.kinds);
  if (place.place === "text" || place.place === "none") return none;
  const listed = caretSections(line, ctx, session.all);
  let index = 0;
  const sections = listed.map((section) => ({
    title: listTitle(section.group),
    items: section.rows.map((row) => rowItem(row, (index += 1), ctx.kinds, line, place)),
  }));
  return {
    rows: listRows(listed),
    sections,
    offersAll: !session.all && caretOffersAll(line, ctx),
  };
}

/** The titles of the name list's groups (`editor.md`, Name list). */
const SECTION_TITLES: Record<"problem" | "variables" | "new", () => string> = {
  problem: () => t("editor.thisProblem"),
  variables: () => t("editor.lists.variables"),
  new: () => "",
};

/** A value list's section title: a name's group as the name list titles it. */
function listTitle(group: ListGroup): string {
  return group === "problem" || group === "variables" || group === "new"
    ? SECTION_TITLES[group]()
    : t(`editor.lists.${group}`);
}
