// The diagnostics a chart node shows, and a diagnostic's message with the button applying its fix.
import { errorText, t } from "@/i18n/t";
import { hoistAssign } from "@/lang/edit";
import type { Diagnostic, NodeId, Program, Stmt } from "@/lang/types";
import { validate } from "@/lang/validate";
import { blocksById, getOwner } from "@/lang/scope";
import { draftText } from "@/lang/walk";
import { Button } from "@/ui/primitives/button";
import { apply } from "./edits";

/** Whether a diagnostic is of a draft, which the learner hasn't finished. */
function isOnDraft(program: Program, d: Diagnostic): boolean {
  return draftText(blocksById(program).get(d.nodeId)) !== undefined;
}

/**
 * The diagnostics chart nodes show, by owner, a statement or a function (`chart.md`, Shapes): none
 * of what the learner hasn't finished, a draft or the statement `unfinished`, a field of whose
 * lines has the keyboard, which only Run or Submit reports (`chart.md`, Editing on the chart,
 * Diagnostics).
 */
export function flaggedOwners(
  program: Program,
  unfinished: NodeId | null,
): Map<NodeId, Diagnostic[]> {
  const flagged = new Map<NodeId, Diagnostic[]>();
  for (const d of validate(program)) {
    const owner = getOwner(program, d.nodeId);
    if (owner === unfinished || isOnDraft(program, d)) continue;
    flagged.set(owner, [...(flagged.get(owner) ?? []), d]);
  }
  return flagged;
}

/** The same diagnostic in another validation of the program: same node, code, and params. */
function isSameDiagnostic(a: Diagnostic, b: Diagnostic): boolean {
  return (
    a.nodeId === b.nodeId &&
    a.code === b.code &&
    JSON.stringify(a.params) === JSON.stringify(b.params)
  );
}

/**
 * The diagnostics statement `id`'s editor shows at its top: those its chart node shows, and first
 * the one Run led to while the program still has it (`editor.md`, Block editor), which Run
 * reported even while a field has the keyboard. A draft's shows on the explanation line instead
 * (`editor.md`, Value line, Drafts).
 */
export function editorDiagnostics(
  program: Program,
  id: NodeId,
  led: Diagnostic | null,
  unfinished: NodeId | null,
): Diagnostic[] {
  const shown = flaggedOwners(program, unfinished).get(id) ?? [];
  const still = findLedDiagnostic(program, led);
  const first = still && !isOnDraft(program, still) && getOwner(program, still.nodeId) === id;
  return first ? [still, ...shown.filter((d) => d !== still)] : shown;
}

/** The diagnostic Run or Submit led to, while the program still has it. */
function findLedDiagnostic(program: Program, led: Diagnostic | null): Diagnostic | undefined {
  return led ? validate(program).find((d) => isSameDiagnostic(d, led)) : undefined;
}

/**
 * The draft of `stmt` that Run or Submit led to, while the program still has it, with the part of
 * its text that its value line underlines: from the error's position, or all of it for
 * `E_NOT_TARGET` (`editor.md`, Value line, Drafts).
 */
export function ledDraft(
  program: Program,
  stmt: Stmt,
  led: Diagnostic | null,
): { diagnostic: Diagnostic; draft: NodeId; from: number } | undefined {
  const still = findLedDiagnostic(program, led);
  if (!still || !isOnDraft(program, still) || getOwner(program, still.nodeId) !== stmt.id) {
    return undefined;
  }
  const { position } = still.params;
  return {
    diagnostic: still,
    draft: still.nodeId,
    from: typeof position === "number" ? position : 0,
  };
}

/** Applies a diagnostic's fix; only the fixes validation names exist. */
function applyFix(diagnostic: Diagnostic): void {
  if (diagnostic.fix !== "hoistAssign") return;
  const { compound, name } = diagnostic.params;
  if (typeof compound === "string" && typeof name === "string") {
    apply((program) => hoistAssign(program, compound, name));
  }
}

/** A diagnostic's message, with the button applying its fix when it has one. */
export function DiagnosticMessage({ diagnostic }: { diagnostic: Diagnostic }) {
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/5 p-2"
      role="alert"
    >
      <span className="flex-1 text-destructive">{errorText(diagnostic)}</span>
      {diagnostic.fix && (
        <Button size="sm" variant="outline" onClick={() => applyFix(diagnostic)}>
          {t(`chart.fix.${diagnostic.fix}`, diagnostic.params)}
        </Button>
      )}
    </div>
  );
}
