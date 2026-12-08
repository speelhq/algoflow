// `Variables` in the `Result` tab (`pages.md`, Result tab): one row per variable of the shown frame,
// written on one line as an assignment writes it and cut at the panel's edge with `…`; a list's or
// a dict's row starts with a toggle that opens its items under it, one line each, or ranges of
// them, and an item that holds a list or a dict opens the same way. Each step highlights the
// innermost line that shows each place it read or wrote, for 300 ms (`views.md`, Highlight).
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { routineVariableNames } from "@/lang/scope";
import { useProgram } from "@/store/program";
import { useRun } from "@/store/run";
import { openKey, useVariables } from "@/store/variables";
import { assignmentSpans } from "@/ui/chart/text";
import { Spans } from "@/ui/editor/Spans";
import { highlightLines, type Highlight } from "./highlight";
import { placeKey, rangeText, variableLines, type VariableLine } from "./variableLines";

/** The indent of each level under a row, in px, as the design draws an item under its row. */
const LEVEL_INDENT = 16;

/** How long a step's highlight stays, in ms (`views.md`, Highlight). */
const HIGHLIGHT_MS = 300;

/** The color of each highlight, as `theme.css` names it. */
const HIGHLIGHT_COLOR: Record<Highlight, string> = {
  read: "var(--read)",
  write: "var(--write)",
};

export function Variables() {
  const state = useRun((s) => s.state);
  const frame = useRun((s) => s.frame);
  const step = useRun((s) => s.step);
  // When the shown step began, so that a line shown later in the step, such as one that the
  // learner opens, lights only for what is left of the step's 300 ms. A layout effect, because
  // it runs before the lines' effects read it.
  const began = useRef(0);
  useLayoutEffect(() => {
    began.current = performance.now();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the time is each step's
  }, [step]);
  const stepEvents = useRun((s) => s.stepEvents);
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
  const highlights = useMemo(
    () => (state ? highlightLines(lines, state.heap, stepEvents) : new Map<string, Highlight>()),
    [lines, state, stepEvents],
  );
  if (!state || !shown) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.variables")}
      </h3>
      <div className="-mx-2 flex flex-col font-mono text-sm" data-testid="variables">
        {lines.map((line) => (
          <Line
            key={placeKey(line.place)}
            line={line}
            step={step}
            began={began}
            highlight={highlights.get(placeKey(line.place)) ?? null}
            toggle={
              line.toggle === null ? (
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
              )
            }
          />
        ))}
      </div>
    </section>
  );
}

/**
 * One line of `Variables`: its toggle, then its text, which lights in its highlight's color for the
 * first `HIGHLIGHT_MS` of each step that touches it, counted from `began`, when the step began; the
 * same line at two steps in a row lights anew. Only the text lights, not the width of the panel,
 * so a short value's light stays beside it.
 */
function Line({
  line,
  step,
  began,
  highlight,
  toggle,
}: {
  line: VariableLine;
  step: number;
  began: RefObject<number>;
  highlight: Highlight | null;
  toggle: ReactNode;
}) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const elapsed = performance.now() - began.current;
    if (highlight === null || elapsed >= HIGHLIGHT_MS) return;
    const color = HIGHLIGHT_COLOR[highlight];
    const animation = element.current?.animate(
      [{ backgroundColor: color }, { backgroundColor: color, offset: 0.7 }, {}],
      HIGHLIGHT_MS,
    );
    if (animation) animation.currentTime = elapsed;
    return () => animation?.cancel();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- each step lights its lines anew
  }, [step, began, highlight]);
  return (
    <div
      className={cn("flex items-center", line.kind === "row" ? "h-8" : "h-[26px]")}
      style={{ paddingLeft: line.kind === "row" ? 0 : line.depth * LEVEL_INDENT }}
      data-testid={line.kind === "row" ? "variable" : "variable-item"}
      data-highlight={highlight ?? undefined}
    >
      {toggle}
      <span
        ref={element}
        className="keep-spaces -ml-1 min-w-0 overflow-hidden rounded px-1 text-ellipsis text-nowrap"
      >
        <LineText line={line} />
      </span>
    </div>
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
