// The canvas: the solution band when the solution is shown, the chart with the run bar over its
// top right, and below the chart the bar of the path bar and the zoom. The Input chart nodes show
// the chosen case and list every case.
import { useCallback, useMemo } from "react";
import type { Challenge } from "@/challenges";
import { caseInputs } from "@/challenges/cases";
import { t } from "@/i18n/t";
import type { ChartNodeId, NodeId, Place, Program, Routine } from "@/lang/types";
import { useEditor } from "@/store/editor";
import { canEdit, isRunMode, useMode, type Mode } from "@/store/mode";
import { useProgram } from "@/store/program";
import { useShallow } from "zustand/react/shallow";
import { useRun, type RunState } from "@/store/run";
import { Chart, ChartFrame } from "@/ui/chart/Chart";
import type { Moves } from "@/ui/chart/drag";
import { layout, type ChartLayout } from "@/ui/chart/layout";
import { toFlowGraph } from "@/lang/flow";
import { measureText, useFontLoads } from "@/ui/chart/measure";
import { toPath, type Path } from "@/ui/chart/path";
import { PathBar } from "@/ui/chart/PathBar";
import { Connector } from "@/ui/editor/Connector";
import { apply } from "@/ui/editor/edits";
import { accepts, findRefusal, tryMove } from "@/ui/editor/moves";
import { replaceProgram } from "@/ui/editor/programs";
import { DiagnosticMessage, flaggedOwners } from "@/ui/editor/diagnostics";
import { BlockEditor } from "@/ui/editor/BlockEditor";
import { Button } from "@/ui/primitives/button";
import { narratePosition } from "@/ui/run/narrate";
import { caseText } from "./caseText";
import { clickChartNode } from "./actions";
import { RUN_BAR_ROOM, RunBar } from "./RunBar";
import { useShownProgram } from "./useShownProgram";

/** Leaves the solution and replaces the learner's program with it, as one undoable edit. */
function loadSolution(challenge: Challenge): void {
  useEditor.getState().showSolution(false);
  replaceProgram(challenge.solution);
}

function SolutionBand({ challenge }: { challenge: Challenge }) {
  const showSolution = useEditor((s) => s.showSolution);
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-2 border-b bg-band/15 px-4"
      data-testid="solution-band"
    >
      <span className="font-semibold">{t("problem.solution.label")}</span>
      <span className="text-muted-foreground">{t("problem.solution.readOnly")}</span>
      <Button className="ml-auto" variant="outline" onClick={() => loadSolution(challenge)}>
        {t("problem.solution.load")}
      </Button>
      <Button onClick={() => showSolution(false)}>{t("problem.solution.back")}</Button>
    </div>
  );
}

/** The routine whose chart the canvas draws. */
const ROUTINE: Routine = "main";

/** The driver fields the chart draws and narrates from. */
type ShownRun = Pick<
  RunState,
  | "status"
  | "step"
  | "total"
  | "outcome"
  | "stepEvents"
  | "state"
  | "frame"
  | "pass"
  | "difference"
  | "activeNode"
  | "taken"
  | "marks"
  | "comparisons"
  | "breakpoint"
>;

/**
 * What the chart draws in run mode, and whether the run stopped on an error there; in build mode
 * the editor shows a diagnostic. The path is the shown frame's, so a chart of another routine
 * shows none.
 */
function useRunPath(
  chart: ChartLayout | null,
  program: Program,
  mode: Mode,
): { path?: Path; failed: boolean } {
  const run: ShownRun = useRun(
    useShallow((s) => ({
      status: s.status,
      step: s.step,
      total: s.total,
      outcome: s.outcome,
      stepEvents: s.stepEvents,
      state: s.state,
      frame: s.frame,
      pass: s.pass,
      difference: s.difference,
      activeNode: s.activeNode,
      taken: s.taken,
      marks: s.marks,
      comparisons: s.comparisons,
      breakpoint: s.breakpoint,
    })),
  );
  return useMemo(() => {
    if (!chart || !isRunMode(mode)) return { failed: false };
    const shown = (run.state?.frames[run.frame]?.routine ?? "main") === ROUTINE;
    const path = toPath(chart, {
      step: run.step,
      finished: run.status === "done",
      activeNode: shown ? run.activeNode : null,
      taken: shown ? run.taken : {},
      marks: shown ? run.marks : {},
      comparisons: shown ? run.comparisons : {},
      breakpoint: run.breakpoint?.routine === ROUTINE ? run.breakpoint.node : null,
    });
    return { path, failed: narratePosition(run, program)?.error ?? false };
  }, [chart, run, program, mode]);
}

export function Canvas({ challenge }: { challenge?: Challenge }) {
  const mine = useProgram((s) => s.program);
  const selectedId = useEditor((s) => s.selectedId);
  const selections = useEditor((s) => s.selections);
  const editing = useEditor((s) => s.editing);
  const hoveredId = useEditor((s) => s.hoveredId);
  const typing = useEditor((s) => s.typing);
  const caseIndex = useRun((s) => s.caseIndex);
  const selectCase = useRun((s) => s.selectCase);
  const mode = useMode();
  // The chart can be changed only in build mode; elsewhere it is drawn read-only.
  const readOnly = !canEdit(mode);
  const fonts = useFontLoads();
  const { program, isSolution } = useShownProgram(challenge);
  // The chosen case is the open program's; a challenge's solution declares the same inputs.
  const chart = useMemo(
    () =>
      fonts
        ? layout(program, toFlowGraph(program, ROUTINE), {
            inputs: caseInputs(mine, caseIndex),
            measure: measureText,
          })
        : null,
    [program, mine, caseIndex, fonts],
  );
  const cases = useMemo(
    () =>
      challenge && {
        labels: challenge.tests.map((test) => caseText(test.inputs)),
        choose: selectCase,
      },
    [challenge, selectCase],
  );
  const { path, failed } = useRunPath(chart, mine, mode);
  const empty = mine.main.length === 0;
  const selectChartNode = useCallback(
    (owner: NodeId, node: ChartNodeId, slot?: string) =>
      clickChartNode(owner, { routine: ROUTINE, node }, slot),
    [],
  );
  const flags = useMemo(() => {
    const flagged = flaggedOwners(mine, typing);
    return {
      owners: new Set(flagged.keys()),
      // oxlint-disable-next-line react/no-unstable-nested-components -- a render function, not a component
      message: (owner: NodeId) => (
        <div className="flex flex-col gap-2">
          {(flagged.get(owner) ?? []).map((diagnostic, i) => (
            // oxlint-disable-next-line react/no-array-index-key -- diagnostics have no id of their own
            <DiagnosticMessage key={i} diagnostic={diagnostic} />
          ))}
        </div>
      ),
    };
  }, [mine, typing]);
  const moves: Moves = useMemo(
    () => ({
      accepts: (owner, place) => accepts(useProgram.getState().program, owner, place),
      refuses: (owner, place) =>
        findRefusal(useProgram.getState().program, owner, place) !== undefined,
      onMove: (owner, place) => {
        const result = tryMove(useProgram.getState().program, owner, place);
        if ("refused" in result) return result.refused;
        apply(() => result.program);
        return null;
      },
    }),
    [],
  );
  const connector = useCallback(
    ({ place }: { place: Place }) => (
      <Connector place={place} first={empty && place.parent === "main"} />
    ),
    [empty],
  );

  return (
    <section className="@container flex min-w-0 flex-1 flex-col" data-testid="canvas">
      {isSolution && challenge && <SolutionBand challenge={challenge} />}
      {chart ? (
        <Chart
          key={isSolution ? "solution" : "mine"}
          chart={chart}
          selectedId={readOnly ? null : selectedId}
          selections={selections}
          hoveredId={hoveredId}
          onSelect={selectChartNode}
          cases={readOnly ? undefined : cases}
          path={path}
          failed={failed}
          connector={readOnly ? undefined : connector}
          moves={readOnly ? undefined : moves}
          flags={readOnly ? undefined : flags}
          editor={readOnly || !selectedId || !editing ? undefined : <BlockEditor id={selectedId} />}
          overlay={<RunBar />}
          overlayRoom={RUN_BAR_ROOM}
          bar={<PathBar />}
        />
      ) : (
        <ChartFrame overlay={<RunBar />} bar={<PathBar />} />
      )}
    </section>
  );
}
