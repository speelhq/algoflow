// `Variables` in the `Result` tab (`pages.md`, Result tab): one row per variable of the shown frame,
// written on one line as an assignment writes it and cut at the panel's edge with `…`; a list's or
// a dict's row starts with a toggle that opens its items under it, one line each, or ranges of
// them, and an item that holds a list or a dict opens the same way.
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useMemo } from "react";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { routineVariableNames } from "@/lang/scope";
import { useProgram } from "@/store/program";
import { useRun } from "@/store/run";
import { openKey, useVariables } from "@/store/variables";
import { assignmentSpans } from "@/ui/chart/text";
import { Spans } from "@/ui/editor/Spans";
import { placeKey, rangeText, variableLines, type VariableLine } from "./variableLines";

/** The indent of each level under a row, in px, as the design draws an item under its row. */
const LEVEL_INDENT = 16;

export function Variables() {
  const state = useRun((s) => s.state);
  const frame = useRun((s) => s.frame);
  const program = useProgram((s) => s.program);
  const opened = useVariables((s) => s.opened);
  const toggle = useVariables((s) => s.toggle);
  const shown = state?.frames[frame];
  const lines = useMemo(
    () =>
      state && shown
        ? variableLines(
            routineVariableNames(program, shown.routine),
            shown.vars,
            state.heap,
            (place) => opened.has(openKey(shown.routine, placeKey(place))),
          )
        : [],
    [program, state, shown, opened],
  );
  if (!state || !shown) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.variables")}
      </h3>
      <div className="-mx-2 flex flex-col font-mono text-sm" data-testid="variables">
        {lines.map((line) => (
          <div
            key={placeKey(line.place)}
            className={cn("flex items-center", line.kind === "row" ? "h-8" : "h-[26px]")}
            style={{ paddingLeft: line.kind === "row" ? 0 : line.depth * LEVEL_INDENT }}
            data-testid={line.kind === "row" ? "variable" : "variable-item"}
          >
            {line.toggle === null ? (
              <span className="w-7 flex-none" aria-hidden="true" />
            ) : (
              <button
                type="button"
                className="flex h-full w-7 flex-none items-center justify-center text-muted-foreground"
                aria-expanded={line.toggle === "open"}
                aria-label={t("result.items", { where: line.where })}
                onClick={() => toggle(shown.routine, placeKey(line.place))}
              >
                {line.toggle === "open" ? (
                  <ChevronDownIcon className="size-4" />
                ) : (
                  <ChevronRightIcon className="size-4" />
                )}
              </button>
            )}
            <span className="keep-spaces min-w-0 flex-1 overflow-hidden text-ellipsis text-nowrap">
              <LineText line={line} />
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A row as an assignment writes it, an item as `label: value`, a range as `[0 … 99]`. */
function LineText({ line }: { line: VariableLine }) {
  switch (line.kind) {
    case "row":
      return <Spans spans={assignmentSpans(line.name, line.value)} />;
    case "item":
      return (
        <>
          <span className="text-muted-foreground">{line.label}:</span> {line.value}
        </>
      );
    case "range":
      return <span className="text-muted-foreground">[{rangeText(line.first, line.last)}]</span>;
  }
}
