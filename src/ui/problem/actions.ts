// The page's Run. With diagnostics present it does not start: it selects the statement that
// owns the first diagnostic and shows its message, or clears the selection for a function's. Run
// acts on the learner's program, so a shown solution gives way to the learner's program first. The
// play button's action, what a click on a chart node does in each mode, and showing the solution.
import { validate } from "@/lang/validate";
import { toFlowGraph } from "@/lang/flow";
import type { NodeId } from "@/lang/types";
import { isStatement, getOwner } from "@/lang/scope";
import { useEditor } from "@/store/editor";
import { useLayout } from "@/store/layout";
import { currentMode } from "@/store/mode";
import { useProgram } from "@/store/program";
import { useProgress } from "@/store/progress";
import { isVisited } from "@/runtime/run";
import { useRun, type Breakpoint } from "@/store/run";
import { useSubmission } from "@/store/submission";

/** Shows the solution on the canvas, and records that the learner saw it (`challenges.md`, Progress). */
export function revealSolution(id: string): void {
  useEditor.getState().showSolution(true);
  useProgress.getState().solutionShown(id);
}

/**
 * Gives the canvas back to the learner's program, and is true when it has no diagnostic; otherwise
 * leads to the first one.
 */
function prepareRun(): boolean {
  const program = useProgram.getState().program;
  const editor = useEditor.getState();
  editor.showSolution(false);
  const [first] = validate(program);
  if (!first) return true;
  const owner = getOwner(program, first.nodeId);
  // A function's diagnostic belongs to the function's editor, which is not built yet.
  editor.showDiagnostic(isStatement(program, owner) ? owner : null, first);
  return false;
}

/** Run, also `Watch this case`: selects `Result`, opening a collapsed panel, where the run is told. */
export function startRun(opts?: { watch?: boolean }): void {
  if (!prepareRun()) return;
  useSubmission.getState().reset();
  useEditor.getState().setTab("result");
  useLayout.getState().setCollapsed(false);
  void useRun.getState().run(opts);
}

/** `Replay` at the run's last step: back to step 0, playing. */
function replay(): void {
  void useRun
    .getState()
    .seek(0)
    .then(() => useRun.getState().play());
}

/**
 * The play button, also Ctrl/Cmd+Enter: `Run`, `Pause`, `Play`, or `Replay` at the run's last
 * step; nothing during the pre-run, where the button is disabled.
 */
export function togglePlay(): void {
  const run = useRun.getState();
  switch (run.status) {
    case "idle":
      if (!run.busy) startRun();
      return;
    case "playing":
      run.pause();
      return;
    case "paused":
      run.play();
      return;
    case "done":
    case "error":
      replay();
      return;
  }
}

/** Submit judges every test on its own runner and selects `Result`. */
export function startSubmit(): void {
  if (!prepareRun()) return;
  useEditor.getState().setTab("result");
  void useSubmission.getState().submit();
}

/** Whether two breakpoints are one chart node of one routine. */
const isSameBreakpoint = (a: Breakpoint | null, b: Breakpoint) =>
  a !== null && a.routine === b.routine && a.node === b.node;

/**
 * A click on a statement's chart node `at`, with the slot clicked: while running it sets or clears
 * the breakpoint on that chart node, pausing first, and does nothing on a junction, which the run
 * never visits; once the run has ended it returns to build mode and selects; in build mode it
 * selects; on the shown solution it does nothing.
 */
export function clickChartNode(owner: NodeId, at: Breakpoint, slot?: string): void {
  const program = useProgram.getState().program;
  // A function's `Start` opens the function's editor, which is not built yet.
  if (!isStatement(program, owner)) return;
  const run = useRun.getState();
  switch (currentMode()) {
    case "running": {
      const node = toFlowGraph(program, at.routine).nodes[at.node];
      if (!node || !isVisited(node)) return;
      if (run.status === "playing") run.pause();
      run.setBreakpoint(isSameBreakpoint(run.breakpoint, at) ? null : at);
      return;
    }
    case "solution":
      return;
    case "ended":
      run.stop();
      break;
    case "build":
      break;
  }
  const editor = useEditor.getState();
  if (slot === undefined) editor.select(owner);
  else editor.selectSlot(owner, slot);
}
