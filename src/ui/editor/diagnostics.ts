// The diagnostics that a block's editor shows, the message below each line of the editor, and the
// blocks and functions whose chart node shows the mark of a diagnostic (`editor.md`, Block editor,
// Diagnostics; `chart.md`, Editing on the chart, Diagnostics).
import { errorText } from "@/i18n/t";
import { blocksById, getOwner, isStatement } from "@/lang/scope";
import type { Diagnostic, NodeId, Program, Stmt } from "@/lang/types";
import { validate } from "@/lang/validate";
import { allExprs, draftText } from "@/lang/walk";
import { findFieldValue, isSameField, stmtFields, type EditedLine, type Field } from "./fields";

/** A diagnostic that an editor shows. */
export type ShownDiagnostic = {
  diagnostic: Diagnostic;
  /** The field of the lines that has the diagnostic's node; null when none has it. */
  field: Field | null;
  /** Where the underline of a draft's text starts; null for a diagnostic of a value. */
  underlineFrom: number | null;
};

/** The same diagnostic in another validation of the program: same node, code, and params. */
function isSameDiagnostic(a: Diagnostic, b: Diagnostic): boolean {
  return (
    a.nodeId === b.nodeId &&
    a.code === b.code &&
    JSON.stringify(a.params) === JSON.stringify(b.params)
  );
}

/** The field of `stmt`'s lines whose value has the node `id`. */
function findFieldWith(stmt: Stmt, id: NodeId): Field | null {
  const hasNode = (field: Field) =>
    [findFieldValue(stmt, field) ?? []]
      .flat()
      .some((value) => [...allExprs(value)].some((expr) => expr.id === id));
  return stmtFields(stmt).find(hasNode) ?? null;
}

/**
 * The diagnostics that the program's editors show, by owner, a statement or a function (`chart.md`,
 * Shapes): each but those of drafts, of which only the one that Run or Submit led to (`led`) shows,
 * while the program still has it.
 */
function shownDiagnostics(
  program: Program,
  led: Diagnostic | null,
): Map<NodeId, ShownDiagnostic[]> {
  const blocks = blocksById(program);
  const shown = new Map<NodeId, ShownDiagnostic[]>();
  for (const diagnostic of validate(program)) {
    const { nodeId, params } = diagnostic;
    const isDraft = draftText(blocks.get(nodeId)) !== undefined;
    if (isDraft && !(led && isSameDiagnostic(diagnostic, led))) continue;
    const owner = getOwner(program, nodeId);
    const field = isStatement(program, owner)
      ? findFieldWith(blocks.get(owner) as Stmt, nodeId)
      : null;
    // An error with no position, such as `E_NOT_TARGET`, is of the whole text.
    const position = typeof params.position === "number" ? params.position : 0;
    const of = { diagnostic, field, underlineFrom: isDraft ? position : null };
    shown.set(owner, [...(shown.get(owner) ?? []), of]);
  }
  return shown;
}

/** The statements and functions whose editor would show a message. */
export function flaggedOwners(program: Program, led: Diagnostic | null): Set<NodeId> {
  return new Set(shownDiagnostics(program, led).keys());
}

/**
 * The diagnostics that the open editor of statement `id` shows: each but those of `filled`, the
 * field that the learner is filling.
 */
export function editorDiagnostics(
  program: Program,
  id: NodeId,
  led: Diagnostic | null,
  filled: Field | null,
): ShownDiagnostic[] {
  const shown = shownDiagnostics(program, led).get(id) ?? [];
  return shown.filter(({ field }) => !isSameField(field, filled));
}

/** A message below a line, and the fields that it marks as errors. */
export type LineMessage = { text: string; fields: Field[] };

/**
 * The messages below each of an editor's lines, each text once per line. The message of a
 * diagnostic that no field has is below the last line, or the only item for a block with no line.
 */
export function lineMessages(
  lines: readonly EditedLine[],
  shown: readonly ShownDiagnostic[],
): LineMessage[][] {
  const below: LineMessage[][] = lines.length > 0 ? lines.map(() => []) : [[]];
  for (const { diagnostic, field } of shown) {
    const line = lines.findIndex(({ tokens }) =>
      tokens.some(({ token }) => "placeholder" in token && token.placeholder === field?.name),
    );
    const messages = below.at(line);
    const text = errorText(diagnostic);
    const same = messages?.find((message) => message.text === text);
    if (same) same.fields.push(...(field ? [field] : []));
    else messages?.push({ text, fields: field ? [field] : [] });
  }
  return below;
}
