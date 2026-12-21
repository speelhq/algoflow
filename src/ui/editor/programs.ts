// What `⋯`, the Accepted view, the solution band, a Playground program's top bar, and the
// Playground page do to a whole program: `Open in Playground` (each input becoming an assignment
// of the chosen case's value at the top of `main`), Export, Import, and replacing a problem's
// program.
import { caseInputs } from "@/challenges/cases";
import { inputValue } from "@/lang/data";
import { migrate } from "@/lang/migrate";
import type { Data, Name, Program, Stmt } from "@/lang/types";
import { createAssignment, createVariable } from "@/blocks/registry";
import { isParseError, createDataExpr } from "@/python/parse";
import { createPlaygroundProgram, useProgram } from "@/store/program";
import { useRun } from "@/store/run";
import { t } from "@/i18n/t";
import { download } from "@/ui/app/download";
import { navigate } from "@/ui/app/route";
import { apply } from "./edits";

/**
 * An input as the emitter writes it: `name = <value>`. A value the blocks cannot write throws,
 * a caller's error: `pnpm check` refuses a challenge input that is one.
 */
function inputAssignment(name: Name, data: Data): Stmt {
  const value = createDataExpr(data);
  if (isParseError(value))
    throw new Error(`no block writes the value of input ${name}: ${JSON.stringify(data)}`);
  return createAssignment(createVariable(name), value);
}

/** The Playground program `Open in Playground` makes of `program`, its inputs valued by `inputs`. */
export function playgroundCopy(
  program: Program,
  title: string,
  inputs: Readonly<Record<Name, Data>>,
): Program {
  const assignments = program.inputs.map(({ name }) =>
    inputAssignment(name, inputValue(inputs, name)),
  );
  const copy = structuredClone(program);
  return { ...copy, title, inputs: [], main: [...assignments, ...copy.main] };
}

/** `Open in Playground` on the open program and the chosen case: stores the copy and opens it. */
export function openInPlayground(title: string): void {
  const { program } = useProgram.getState();
  const inputs = caseInputs(program, useRun.getState().caseIndex);
  const id = createPlaygroundProgram(playgroundCopy(program, title, inputs));
  navigate({ page: "program", id });
}

/**
 * A program's title as its row, the delete dialog, the browser tab, and Export show it:
 * `playground.untitled` when it is empty or only spaces (`pages.md`, Playground page).
 */
export function shownTitle(title: string): string {
  return title.trim() === "" ? t("playground.untitled") : title;
}

/** The name Export gives the file: `<title>.algoflow.json`. */
export function exportName(title: string): string {
  return `${shownTitle(title)}.algoflow.json`;
}

/** Export: gives the learner `program` as `<title>.algoflow.json`. */
export function exportProgram(program: Program): void {
  const name = exportName(program.title);
  download(name, `${JSON.stringify(program, null, 2)}\n`, "application/json");
}

/**
 * Replaces the open problem's program with `next` as one undoable edit, with the problem's
 * `challengeId` and inputs (`Load into my program`).
 */
export function replaceProgram(next: Program): void {
  apply((program) => ({
    ...structuredClone(next),
    challengeId: program.challengeId,
    inputs: program.inputs,
  }));
}

/** Import: the program a file holds, or undefined when `migrate()` rejects it. */
export function parseProgramFile(text: string): Program | undefined {
  try {
    return migrate(JSON.parse(text));
  } catch {
    return undefined;
  }
}
