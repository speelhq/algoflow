// The driver. Run first executes the whole program on a throwaway runner
// (the pre-run), so the length of the run, how it ends, and the step of every print are known
// before playback. The shown Runner, the play timer, and the cancel token live in module
// scope; the store holds what the UI renders. A backward Seek replays a fresh runner
// that reaches the same position, so a step number fully identifies a position.
import { create } from "zustand";
import { caseInputs, findCase } from "@/challenges/cases";
import { judge, type TestResult } from "@/challenges/judge";
import { firstDifferingRow, watchStep, type WatchStep } from "@/challenges/rows";
import { testSeed, type Test } from "@/challenges/types";
import { toFlowGraph } from "@/lang/flow";
import type {
  ChartNodeId,
  Data,
  FlowGraph,
  FlowRegion,
  Name,
  NodeId,
  Program,
  Routine,
} from "@/lang/types";
import { canRun } from "@/lang/validate";
import { diamondExprs } from "@/lang/walk";
import { clamp } from "@/lib/utils";
import { collectOutcome, isDone } from "@/runtime/outcome";
import { isVisited, run as startRunner } from "@/runtime/run";
import type { Done, Event, Runner, State } from "@/runtime/types";
import { runInBatches, type Work } from "./batches";
import { useLayout } from "./layout";
import { useProgram } from "./program";
import { copyState, createSteps, type Step, type Steps } from "./steps";

export type Status = "idle" | "paused" | "playing" | "done" | "error";

/** A chart node of a routine, where the run pauses (`interpreter.md`, Controls). */
export type Breakpoint = { routine: Routine; node: ChartNodeId };

export type RunState = {
  status: Status;
  /** A pre-run, a Seek, or a Skip is working through its batches. */
  busy: boolean;
  step: number;
  /** The visible steps of the whole run; after an error the failing step is step `total`. */
  total: number;
  /** How the pre-run ended. */
  outcome: Done | null;
  /** The visible step of each `print`; `prints[i]` produced line `i` of the output. */
  prints: number[];
  /** The events of the current visible step; none at step 0. */
  stepEvents: Event[];
  /** For a step of a loop's take, the loop's passes since the visit that entered it; else null. */
  pass: number | null;
  /**
   * The shown frame's loop variables while the run is outside their loop, which `Variables` gives
   * no row, because no statement there can read them (`pages.md`, Result tab).
   */
  loopVarsOutside: ReadonlySet<Name>;
  /** The chart node of the current step, or of the failing step, in the shown frame's routine. */
  activeNode: ChartNodeId | null;
  state: State | null;
  /** The index of the frame shown; it follows the running frame. */
  frame: number;
  stdout: string[];
  /** The last answer of each diamond and check in the shown frame's current pass (✓ / ✗). */
  marks: Record<ChartNodeId, boolean>;
  /**
   * Per diamond, the result of each comparison inside its condition by the comparison's node id,
   * cleared with the diamond's mark.
   */
  comparisons: Record<ChartNodeId, Record<NodeId, boolean>>;
  /**
   * The chart nodes visited in the shown frame's current pass, each with the order of its last
   * visit, so an edge to a chart node visited earlier isn't on the path yet (`run.md`, The path).
   */
  taken: Record<ChartNodeId, number>;
  breakpoint: Breakpoint | null;
  /** The chosen case, an index into the challenge's tests. */
  caseIndex: number;
  /** The chosen case's verdict, once the shown run is at its end. */
  verdict: TestResult | null;
  /** Where a run started by `Watch this case` opened, for the narration at that step. */
  difference: WatchStep | null;
  /** Pre-runs, then plays; with `watch`, opens paused at the first difference. */
  run: (opts?: { watch?: boolean }) => Promise<void>;
  stepOnce: () => void;
  play: () => void;
  pause: () => void;
  seek: (step: number) => Promise<void>;
  back: () => Promise<void>;
  skip: () => Promise<void>;
  stop: () => void;
  setBreakpoint: (breakpoint: Breakpoint | null) => void;
  selectCase: (index: number) => void;
};

// ---------------------------------------------------------------- module state

type Origin = {
  program: Program;
  inputs: Readonly<Record<Name, Data>>;
  seed: number;
  test: Test | undefined;
};
/** What the pre-run found, with the chosen case's verdict. */
type Findings = {
  total: number;
  outcome: Done;
  prints: number[];
  verdict: TestResult | null;
  difference: WatchStep;
};
/** A frame's path and marks in its current pass (`run.md`, Path and marks). */
type FramePath = {
  routine: Routine;
  /** The chart node of the frame's last visit. */
  at: ChartNodeId | null;
  marks: Record<ChartNodeId, boolean>;
  comparisons: Record<ChartNodeId, Record<NodeId, boolean>>;
  taken: Record<ChartNodeId, number>;
  /** Each loop's passes since the visit that entered it, by its diamond or check. */
  passes: Map<ChartNodeId, number>;
  /**
   * The loops' variables, by name, each from its loop's last take: the loop's check, and whether
   * the run is still inside the loop, from the take to the check that ends the loop. A name that a
   * loop takes is no other variable of the routine (`language.md`, Scope, Visibility).
   */
  loopVars: Map<Name, { check: ChartNodeId; inside: boolean }>;
};
type Projection = {
  step: number;
  /** The current step; null at step 0 and at the end of a run that failed with no step. */
  current: Step | null;
  /** One path per frame, the running frame's last. */
  paths: FramePath[];
  /** The order of the last visit, which `taken` records. */
  visits: number;
  /**
   * A frame that the current step's `call` pushes, or a `return` pops, from the next step on, so
   * the step that ends at either shows the frame it holds on top (`interpreter.md`, Runner, Calls).
   */
  pending: { push: Routine } | "pop" | null;
};
/** A routine's loops: each loop's chart nodes inside its body, the take included, by its diamond or check. */
type Loops = { bodies: Map<ChartNodeId, Set<ChartNodeId>>; checks: Map<ChartNodeId, ChartNodeId> };

let runner: Runner | null = null;
/** The shown runner read a visible step at a time. */
let steps: Steps | null = null;
let origin: Origin | null = null;
let findings: Findings | null = null;
let projection: Projection = freshProjection();
let breakpoint: Breakpoint | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
/** Bumped by every action; an async action that finds it changed after an `await` gives up. */
let generation = 0;
/** The step a Seek in flight is heading for, so that Back stacks while it is held. */
let target: number | null = null;
/** The run was started by `Watch this case`. */
let watching = false;
const NO_PRINTS: number[] = [];
const NO_EVENTS: Event[] = [];
const NO_NAMES: ReadonlySet<Name> = new Set();

function freshPath(routine: Routine): FramePath {
  return {
    routine,
    at: null,
    marks: {},
    comparisons: {},
    taken: {},
    passes: new Map(),
    loopVars: new Map(),
  };
}

function freshProjection(): Projection {
  return { step: 0, current: null, paths: [freshPath("main")], visits: 0, pending: null };
}

function clearTimer(): void {
  if (timer !== null) clearInterval(timer);
  timer = null;
}

function cancel(): void {
  generation += 1;
  target = null;
  clearTimer();
}

function snapshot(): State | null {
  return runner ? copyState(runner.state()) : null;
}

/** Every chart node of `region`, at any depth. */
function regionNodes(region: FlowRegion): ChartNodeId[] {
  return region.flatMap((part) => {
    if ("node" in part) return [part.node];
    if ("branch" in part) {
      const { cond, yes, no, merge } = part.branch;
      return [
        cond,
        ...regionNodes(yes),
        ...regionNodes(no),
        ...(merge === undefined ? [] : [merge]),
      ];
    }
    const { top, check, take, body, exit } = part.loop;
    return [top, check, ...(take === undefined ? [] : [take]), ...regionNodes(body), exit];
  });
}

const loopsCache = new WeakMap<FlowGraph, Loops>();

/** The loops of `graph`, found once per graph. */
function getLoops(graph: FlowGraph): Loops {
  const found = loopsCache.get(graph);
  if (found) return found;
  const loops: Loops = { bodies: new Map(), checks: new Map() };
  const visit = (region: FlowRegion): void => {
    for (const part of region) {
      if ("branch" in part) {
        visit(part.branch.yes);
        visit(part.branch.no);
      } else if ("loop" in part) {
        const { check, take, body } = part.loop;
        const inside = regionNodes(body);
        if (take !== undefined) {
          inside.push(take);
          loops.checks.set(take, check);
        }
        loops.bodies.set(check, new Set(inside));
        visit(body);
      }
    }
  };
  visit(graph.region);
  loopsCache.set(graph, loops);
  return loops;
}

/** Clears a diamond's mark, and its comparisons' marks with it (`run.md`, Path and marks). */
function clearMark(path: FramePath, node: ChartNodeId): void {
  delete path.marks[node];
  delete path.comparisons[node];
}

function getPath(): FramePath {
  const path = projection.paths.at(-1);
  if (!path) throw new Error("no frame's path");
  return path;
}

/**
 * Records the answer of the running frame's diamond or check: its mark, and for a loop's `Yes` a
 * new pass, which takes the loop's body off the path and clears its marks.
 */
function answer(program: Program, path: FramePath, node: ChartNodeId, yes: boolean): void {
  path.marks[node] = yes;
  const body = getLoops(toFlowGraph(program, path.routine)).bodies.get(node);
  if (!yes || !body) return;
  for (const inside of body) {
    clearMark(path, inside);
    delete path.taken[inside];
  }
  path.passes.set(node, (path.passes.get(node) ?? 0) + 1);
}

/** Feeds one event of a step into the projection (no store update). */
function project(program: Program, event: Event): void {
  const p = projection;
  const path = getPath();
  switch (event.type) {
    case "visit": {
      const node = event.node;
      clearMark(path, node);
      const loops = getLoops(toFlowGraph(program, path.routine));
      // A visit outside a loop and its check leaves the loop, after its last check or a `break`.
      for (const loopVar of path.loopVars.values()) {
        if (node !== loopVar.check && !loops.bodies.get(loopVar.check)?.has(node)) {
          loopVar.inside = false;
        }
      }
      const body = loops.bodies.get(node);
      // A visit from outside a loop's body enters the loop; one from its body goes on with it.
      if (body && path.at !== node && (path.at === null || !body.has(path.at))) {
        path.passes.set(node, 0);
      }
      p.visits += 1;
      path.taken[node] = p.visits;
      path.at = node;
      return;
    }
    case "compare": {
      const found = diamondExprs(program).get(event.nodeId);
      const at = path.at;
      const block = at === null ? undefined : toFlowGraph(program, path.routine).nodes[at]?.block;
      if (!found || at === null || found.stmt !== block) return;
      if (found.mark === "diamond") answer(program, path, at, event.result);
      if (found.mark === "comparison") {
        path.comparisons[at] = { ...path.comparisons[at], [event.nodeId]: event.result };
      }
      return;
    }
    case "next":
      if (path.at !== null) answer(program, path, path.at, event.value !== undefined);
      return;
    case "write": {
      const checks = getLoops(toFlowGraph(program, path.routine)).checks;
      const check = path.at === null ? undefined : checks.get(path.at);
      if (check !== undefined && "var" in event.ref) {
        path.loopVars.set(event.ref.var, { check, inside: true });
      }
      return;
    }
    case "call": {
      const fn = program.functions.find((each) => each.name === event.fn);
      if (!fn) throw new Error(`unknown function ${event.fn}`);
      p.pending = { push: fn.id };
      return;
    }
    case "return":
      p.pending = "pop";
      return;
    default:
      return;
  }
}

function isAtEnd(): boolean {
  return findings !== null && projection.step >= findings.total;
}

/** One visible step (`steps.ts`), giving the number of its events; call only before the end. */
function advance(): number {
  if (!runner || !steps || !findings || !origin) return 0;
  const next = steps.next();
  if (isDone(next)) {
    projection.step = findings.total;
    return 0;
  }
  projection.step += 1;
  projection.current = next;
  applyPending();
  for (const event of next.events) project(origin.program, event);
  if (projection.step < findings.total) return next.events.length;
  // The last step of the run: one more `next()` lets the frames unwind. A `return` that ends the
  // run, or that its caller fails right after, gives back the caller's path at once, and the step
  // shows the caller's visit, because no later step will.
  runner.next();
  if (projection.pending === "pop") {
    applyPending();
    const at = getPath().at;
    if (at !== null) projection.current = { ...next, node: at };
  }
  return next.events.length;
}

/**
 * Pushes the frame that the last step's `call` started, with no path and no marks, or pops the
 * one that its `return` ended, giving back the caller's path and marks as they were.
 */
function applyPending(): void {
  const { pending } = projection;
  if (pending === "pop") projection.paths.pop();
  else if (pending) projection.paths.push(freshPath(pending.push));
  projection.pending = null;
}

/** The step just taken is a visit of the breakpoint's chart node, from its start. */
function isAtBreakpoint(): boolean {
  const current = projection.current;
  return (
    breakpoint !== null &&
    current !== null &&
    current.visit &&
    current.node === breakpoint.node &&
    getPath().routine === breakpoint.routine
  );
}

/** The print of the verdict's first differing line, or the last step of the run. */
function differenceStep(verdict: TestResult | null, prints: number[], total: number): WatchStep {
  const first = verdict?.status === "fail" ? firstDifferingRow(verdict.rows) : null;
  return watchStep(first, prints, total);
}

function originFor(caseIndex: number): Origin | null {
  const program = useProgram.getState().program;
  if (!canRun(program)) return null;
  const test = findCase(program, caseIndex);
  return { program, inputs: caseInputs(program, caseIndex), seed: testSeed(test), test };
}

function reset(from: Origin): void {
  runner = startRunner(from.program, from.inputs, from.seed);
  steps = createSteps(runner, from.program);
  projection = freshProjection();
}

/** The whole run on a throwaway runner, in batches; undefined when another action took over. */
async function prerun(from: Origin, mine: number): Promise<Findings | undefined> {
  const probe = startRunner(from.program, from.inputs, from.seed);
  const visible = createSteps(probe, from.program);
  const prints: number[] = [];
  let count = 0;
  let found: Findings | undefined;
  const step = (): Work => {
    // The pre-run shows no step.
    const next = visible.next();
    if (isDone(next)) {
      // A failed run's last step is the failing visit's, which ends with the error.
      const total = count;
      const verdict = from.test ? judge(from.test, collectOutcome(probe, next)) : null;
      found = {
        total,
        outcome: next,
        prints,
        verdict,
        difference: differenceStep(verdict, prints, total),
      };
      return "finished";
    }
    count += 1;
    for (const event of next.events) if (event.type === "print") prints.push(count);
    return next.events.length;
  };
  const finished = await runInBatches(
    step,
    () => {},
    () => mine !== generation,
  );
  return finished ? found : undefined;
}

export const useRun = create<RunState>()((set, get) => {
  /**
   * Publishes the projection; a position at the end of the run decides the status itself.
   * `busy` while a pre-run, a Seek, or a Skip works through its batches.
   */
  const publish = (status: Status, busy: boolean) => {
    const p = projection;
    const ended = runner !== null && isAtEnd();
    if (ended) clearTimer();
    const outcome = findings?.outcome ?? null;
    const state = snapshot();
    const path = getPath();
    const current = p.current;
    const check =
      current && origin
        ? getLoops(toFlowGraph(origin.program, path.routine)).checks.get(current.node)
        : undefined;
    set({
      status: ended && outcome ? outcome.type : status,
      busy,
      step: p.step,
      total: findings?.total ?? 0,
      outcome,
      prints: findings?.prints ?? NO_PRINTS,
      stepEvents: current?.events ?? NO_EVENTS,
      pass: check === undefined ? null : (path.passes.get(check) ?? null),
      loopVarsOutside: new Set(
        [...path.loopVars].filter(([, loopVar]) => !loopVar.inside).map(([name]) => name),
      ),
      activeNode: current?.node ?? null,
      state,
      frame: state ? state.frames.length - 1 : 0,
      stdout: runner?.stdout() ?? [],
      marks: { ...path.marks },
      comparisons: { ...path.comparisons },
      taken: { ...path.taken },
      breakpoint,
      verdict: ended ? (findings?.verdict ?? null) : null,
      difference: watching ? (findings?.difference ?? null) : null,
    });
  };

  const isRunning = () => runner !== null && !isAtEnd();

  /**
   * Steps up to `until` in batches, publishing `status` once per batch; with `breaks`
   * it also stops on arriving at the breakpoint. False when another action took over.
   */
  const stepUntil = (until: number, breaks: boolean, status: Status): Promise<boolean> => {
    const mine = generation;
    return runInBatches(
      () => {
        if (projection.step >= until) return "finished";
        const events = advance();
        return breaks && !isAtEnd() && isAtBreakpoint() ? "finished" : events;
      },
      () => publish(status, true),
      () => mine !== generation,
    );
  };

  /** Takes one step of Play, and pauses at the breakpoint. */
  const tick = () => {
    if (!isRunning()) {
      clearTimer();
      return;
    }
    advance();
    if (!isAtEnd() && isAtBreakpoint()) {
      clearTimer();
      publish("paused", false);
    } else publish("playing", false);
  };

  /** Replaces any play timer with one that calls `tick` at the play speed. */
  const armTimer = () => {
    clearTimer();
    timer = setInterval(tick, 1000 / useLayout.getState().speed);
  };

  // A new speed takes effect on the running play timer.
  useLayout.subscribe((current, previous) => {
    if (current.speed !== previous.speed && timer !== null) armTimer();
  });

  return {
    status: "idle",
    busy: false,
    step: 0,
    total: 0,
    outcome: null,
    prints: [],
    stepEvents: NO_EVENTS,
    pass: null,
    loopVarsOutside: NO_NAMES,
    activeNode: null,
    state: null,
    frame: 0,
    stdout: [],
    marks: {},
    comparisons: {},
    taken: {},
    breakpoint: null,
    caseIndex: 0,
    verdict: null,
    difference: null,

    async run(opts) {
      const from = originFor(get().caseIndex);
      if (!from) return;
      get().stop();
      const mine = generation;
      set({ busy: true });
      const made = await prerun(from, mine);
      if (!made) return;
      origin = from;
      findings = made;
      reset(from);
      watching = opts?.watch === true;
      if (watching) {
        if (await stepUntil(made.difference.step, false, "paused")) publish("paused", false);
        return;
      }
      if (!isAtEnd()) armTimer();
      publish("playing", false);
    },

    stepOnce() {
      if (!isRunning() || get().busy) return;
      cancel();
      advance();
      publish("paused", false);
    },

    play() {
      if (!isRunning() || get().busy || timer !== null) return;
      cancel();
      armTimer();
      publish("playing", false);
    },

    pause() {
      if (!isRunning()) return;
      cancel();
      publish("paused", false);
    },

    async seek(step) {
      if (!runner || !findings || !origin) return;
      const to = clamp(Math.round(step), 0, findings.total);
      cancel();
      target = to;
      // Forward: the current runner goes on; backward: a fresh runner from step 0.
      if (to < projection.step) reset(origin);
      if (!(await stepUntil(to, false, "paused"))) return;
      target = null;
      publish("paused", false);
    },

    back() {
      return get().seek((target ?? projection.step) - 1);
    },

    async skip() {
      if (!isRunning() || !findings) return;
      cancel();
      publish("playing", true);
      if (await stepUntil(findings.total, true, "playing")) publish("paused", false);
    },

    stop() {
      cancel();
      runner = null;
      steps = null;
      origin = null;
      findings = null;
      watching = false;
      breakpoint = null;
      projection = freshProjection();
      publish("idle", false);
    },

    setBreakpoint(chosen) {
      if (!isRunning() || !origin) return;
      // The run visits no junction, terminal, or Input chart node, so none holds a breakpoint.
      if (chosen) {
        const node = toFlowGraph(origin.program, chosen.routine).nodes[chosen.node];
        if (!node || !isVisited(node))
          throw new Error(`chart node ${chosen.node} is never visited`);
      }
      breakpoint = chosen;
      set({ breakpoint });
    },

    selectCase(index) {
      get().stop();
      set({ caseIndex: index });
    },
  };
});

// A new program discards the runner, as an edit made during the pre-run does; opening a program
// chooses its case (`open.ts`).
useProgram.subscribe((current, previous) => {
  if (current.program !== previous.program) useRun.getState().stop();
});
