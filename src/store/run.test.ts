// The driver: pre-run, Step, Play, Seek, Back, Stop; its state; breakpoint and Skip; marks; the
// verdict; Seek replays identically.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findChallenge, type Challenge } from "@/challenges";
import type { Expr } from "@/lang/types";
import { canRun } from "@/lang/validate";
import { allExprs } from "@/lang/walk";
import { isParseError, parse } from "@/python/parse";
import { ast, runAll, createTestId } from "@/blocks/testing";
import { SPEEDS, useLayout } from "./layout";
import { BATCH } from "./batches";
import { useProgram } from "./program";
import { useRun, type RunState } from "./run";
import { settle } from "./testing";

const { assign, num, bin, v, print, each, range, if_, while_, str, exprStmt, call, ret, program } =
  ast;

/** A problem whose one case gives a list: only a case puts a list into a run's state. */
const lists = vi.hoisted((): Challenge => ({
  id: "lists",
  title: { en: "Lists" },
  difficulty: "easy",
  topics: ["lists"],
  description: { en: "" },
  inputs: [{ name: "nums", kind: "list" }],
  tests: [{ inputs: { nums: [4, 5] }, expect: { variables: {} } }],
  hints: [],
  solution: { version: 2, title: "", inputs: [], classes: [], functions: [], main: [] },
}));

vi.mock("@/challenges", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/challenges")>();
  return {
    ...real,
    findChallenge: (id: string | undefined) => (id === lists.id ? lists : real.findChallenge(id)),
  };
});

const createCountingProgram = () => program([each("i", range(num(3)), [print(v("i"))])]);
/** A loop of `BATCH` passes: `3 × BATCH + 1` visible steps, more than one batch. */
const createLongProgram = () => program([each("i", range(num(BATCH)), [print(v("i"))])]);
const LONG_TOTAL = 3 * BATCH + 1;

const run = () => useRun.getState();

function parseExpr(python: string): Expr {
  const parsed = parse(python);
  if (isParseError(parsed)) throw new Error(python);
  return parsed;
}

/** Run, then Pause at step 0: where most cases start. */
async function runAndPause(): Promise<void> {
  await settle(run().run());
  run().pause();
}

function position(s: RunState) {
  return {
    status: s.status,
    step: s.step,
    lastEvent: s.lastEvent,
    pass: s.pass,
    activeId: s.activeId,
    stdout: s.stdout,
    marks: s.marks,
    comparisons: s.comparisons,
    taken: s.taken,
    frame: s.frame,
    vars: s.state?.frames.map((frame) => [...frame.vars]),
  };
}

function fizzbuzz() {
  const challenge = findChallenge("fizzbuzz");
  if (!challenge) throw new Error("fizzbuzz missing");
  return challenge;
}

describe("run store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useProgram.setState({ program: createCountingProgram() });
    run().stop();
    useRun.setState({ caseIndex: 0 });
    useLayout.setState({ speed: SPEEDS.normal });
  });
  afterEach(() => {
    run().stop();
    vi.useRealTimers();
  });

  // ------------------------------------------------------------ state

  it("starts idle with every field empty", () => {
    expect(run()).toMatchObject({
      status: "idle",
      busy: false,
      step: 0,
      total: 0,
      outcome: null,
      prints: [],
      lastEvent: null,
      pass: null,
      activeId: null,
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
    });
  });

  it("no runner before Run: Step, Play, Seek, Skip, and a breakpoint do nothing while idle", async () => {
    run().stepOnce();
    run().play();
    run().setBreakpoint("x");
    await run().seek(3);
    await run().skip();
    expect(run()).toMatchObject({ status: "idle", step: 0, breakpoint: null });
  });

  // ------------------------------------------------------------ pre-run

  it("pre-run: total, outcome, and the step of each print; then step 0, playing", async () => {
    await settle(run().run());
    expect(run()).toMatchObject({
      status: "playing",
      busy: false,
      step: 0,
      total: 10,
      outcome: { type: "done", events: 10, loops: 3 },
      prints: [4, 7, 10],
      lastEvent: null,
      stdout: [],
    });
    expect(run().state?.frames).toHaveLength(1);
  });

  it("pre-run: batches of BATCH with setTimeout(0) between them; idle and busy meanwhile", async () => {
    useProgram.setState({ program: createLongProgram() });
    const action = run().run();
    expect(run()).toMatchObject({ status: "idle", busy: true, total: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(run()).toMatchObject({ status: "idle", busy: true, total: 0 });
    expect(vi.getTimerCount()).toBe(1);
    await settle(action);
    expect(run()).toMatchObject({ status: "playing", busy: false, step: 0, total: LONG_TOTAL });
    expect(run().prints).toHaveLength(BATCH);
    expect(run().prints[BATCH - 1]).toBe(LONG_TOTAL);
  });

  it("error run: the failing step is step total, with no event and the error's statement", async () => {
    const div = bin("/", num(1), num(0));
    const stmt = assign("x", div);
    useProgram.setState({ program: program([stmt]) });
    await runAndPause();
    expect(run()).toMatchObject({
      total: 2,
      outcome: {
        type: "error",
        error: { nodeId: div.id, code: "E_DIV_ZERO", params: {} },
        events: 1,
      },
    });
    run().stepOnce();
    expect(run()).toMatchObject({ status: "paused", step: 1, lastEvent: { type: "enter" } });
    run().stepOnce();
    expect(run()).toMatchObject({ status: "error", step: 2, lastEvent: null, activeId: stmt.id });
    const stepped = position(run());
    await run().seek(1);
    expect(run().status).toBe("paused");
    await run().seek(2);
    expect(position(run())).toEqual(stepped);
  });

  it("an empty main is done at 0 of 0 and arms no timer", async () => {
    useProgram.setState({ program: program([]) });
    await settle(run().run());
    expect(run()).toMatchObject({ status: "done", step: 0, total: 0 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a pre-run that never ends reports E_EVENT_LIMIT with the failing step as total", async () => {
    vi.useRealTimers();
    useProgram.setState({ program: program([while_(ast.bool(true), [])]) });
    await run().run();
    const { total, outcome } = run();
    run().stop();
    expect(total).toBe(1_000_001);
    expect(outcome).toMatchObject({ type: "error", error: { code: "E_EVENT_LIMIT" } });
  }, 60_000);

  it("a program with diagnostics never starts", async () => {
    useProgram.setState({ program: program([print(v("ghost"))]) });
    expect(canRun(useProgram.getState().program)).toBe(false);
    await run().run();
    expect(run()).toMatchObject({ status: "idle", busy: false });
  });

  // ------------------------------------------------------------ Step, Play

  it("Step: one visible step per call, state refreshed each time", async () => {
    await runAndPause();
    run().stepOnce();
    expect(run()).toMatchObject({ status: "paused", step: 1, lastEvent: { type: "enter" } });
    run().stepOnce();
    expect(run()).toMatchObject({
      step: 2,
      lastEvent: { type: "loop", ref: { var: "i" } },
      pass: 1,
    });
    expect(run().activeId).toBe(useProgram.getState().program.main[0]?.id);
    expect(run().state?.frames[0]?.vars.get("i")).toEqual({ t: "int", v: 0 });
  });

  it("Play: one Step every 1000/speed ms at the layout's speed; a new speed re-arms the timer", async () => {
    await settle(run().run());
    vi.advanceTimersByTime(245);
    expect(run().step).toBe(0);
    vi.advanceTimersByTime(10);
    expect(run().step).toBe(1);
    useLayout.setState({ speed: SPEEDS.fast });
    vi.advanceTimersByTime(70);
    expect(run().step).toBe(2);
    run().pause();
    expect(run().status).toBe("paused");
    vi.advanceTimersByTime(1000);
    expect(run().step).toBe(2);
    run().play();
    vi.advanceTimersByTime(70);
    expect(run()).toMatchObject({ status: "playing", step: 3 });
  });

  it("the run is done on reaching step total; a finished run ignores Step and Play", async () => {
    await settle(run().run());
    vi.advanceTimersByTime(250 * 10);
    expect(run()).toMatchObject({ status: "done", step: 10, stdout: ["0", "1", "2"] });
    expect(vi.getTimerCount()).toBe(0);
    run().stepOnce();
    run().play();
    expect(run()).toMatchObject({ status: "done", step: 10 });
  });

  it("the frames have unwound when a call ends the run", async () => {
    const fn = { id: createTestId(), name: "one", params: [], body: [ret(num(1))] };
    useProgram.setState({ program: program([exprStmt(call("one"))], { functions: [fn] }) });
    await runAndPause();
    await run().seek(3);
    expect(run()).toMatchObject({ status: "paused", frame: 1 });
    run().stepOnce();
    expect(run()).toMatchObject({
      status: "done",
      step: 4,
      frame: 0,
      lastEvent: { type: "return" },
    });
  });

  it("an exchange is one visible step: the pre-run counts it once and Step shows it", async () => {
    useProgram.setState({
      program: program([assign("x", num(1)), assign("y", num(2)), ast.swap(v("x"), v("y"))]),
    });
    await runAndPause();
    expect(run().total).toBe(6);
    await run().seek(5);
    run().stepOnce();
    expect(run()).toMatchObject({
      status: "done",
      step: 6,
      lastEvent: { type: "swap", a: { var: "x" }, b: { var: "y" } },
    });
    expect([...(run().state?.frames[0]?.vars ?? [])]).toEqual([
      ["x", { t: "int", v: 2 }],
      ["y", { t: "int", v: 1 }],
    ]);
  });

  it("a write before a call is shown before the call's frame, by Seek and Step alike", async () => {
    const fn = { id: createTestId(), name: "f", params: [], body: [ret(num(1))] };
    const exchange = ast.swap(ast.item(v("nums"), num(0)), ast.item(v("nums"), call("f")));
    const nums = assign("nums", ast.list(num(1), num(2)));
    useProgram.setState({ program: program([nums, exchange], { functions: [fn] }) });
    await runAndPause();
    // nums ←, then the swap: f's call, enter, return, two reads; the write; f again; the write.
    expect(run().total).toBe(13);
    await run().seek(9);
    const seeked = position(run());
    expect(seeked).toMatchObject({
      frame: 0,
      lastEvent: { type: "write", ref: { heap: 1, index: 0 } },
    });
    expect(seeked.vars).toHaveLength(1);
    run().stepOnce();
    expect(run()).toMatchObject({ frame: 1, lastEvent: { type: "call" } });
    await run().seek(0);
    for (let k = 1; k <= 9; k += 1) run().stepOnce();
    expect(position(run())).toEqual(seeked);
  });

  // ------------------------------------------------------------ Seek, Back, Stop

  it("Seek rebuilds the position from every event it passes, forward or from a fresh runner", async () => {
    const hit = if_(bin("==", v("i"), num(1)), [print(v("i"))]);
    useProgram.setState({ program: program([each("i", range(num(3)), [hit])]) });
    const reference = runAll(useProgram.getState().program).events;
    await runAndPause();
    await run().seek(7);
    const forward = position(run());
    expect(forward.lastEvent).toEqual(reference[6]);
    await run().seek(12);
    expect(run().status).toBe("done");
    await run().seek(7);
    expect(position(run())).toEqual(forward);
    await run().seek(0);
    expect(position(run())).toMatchObject({ step: 0, lastEvent: null, stdout: [], taken: {} });
    for (let k = 1; k <= 7; k += 1) run().stepOnce();
    expect(position(run())).toEqual(forward);
  });

  it("Seek clamps to [0, total]; Back is Seek(step - 1) and leaves a finished run paused", async () => {
    await runAndPause();
    await run().seek(99);
    expect(run()).toMatchObject({ status: "done", step: 10 });
    await run().back();
    expect(run()).toMatchObject({ status: "paused", step: 9, stdout: ["0", "1"] });
    await run().seek(-4);
    expect(run()).toMatchObject({ status: "paused", step: 0 });
    await run().back();
    expect(run().step).toBe(0);
  });

  it("Seek works in batches and is busy meanwhile; Back held during it stacks on its target", async () => {
    useProgram.setState({ program: createLongProgram() });
    await runAndPause();
    const seeking = run().seek(LONG_TOTAL - 100);
    expect(run()).toMatchObject({ status: "paused", busy: true, step: BATCH });
    const first = run().back();
    const second = run().back();
    await settle(Promise.all([seeking, first, second]).then(() => {}));
    expect(run()).toMatchObject({ status: "paused", busy: false, step: LONG_TOTAL - 102 });
  });

  it("Stop discards the runner, the pre-run's findings, and the timer", async () => {
    await settle(run().run());
    vi.advanceTimersByTime(1000);
    run().stop();
    expect(run()).toMatchObject({
      status: "idle",
      step: 0,
      total: 0,
      outcome: null,
      prints: [],
      lastEvent: null,
      state: null,
      stdout: [],
      marks: {},
      taken: {},
    });
    vi.advanceTimersByTime(1000);
    expect(run().step).toBe(0);
  });

  it("Stop during a pre-run publishes nothing later; a second Run in flight wins", async () => {
    useProgram.setState({ program: createLongProgram() });
    const stopped = run().run();
    run().stop();
    await settle(stopped);
    expect(run()).toMatchObject({ status: "idle", busy: false, total: 0 });
    const first = run().run();
    const second = run().run();
    await settle(Promise.all([first, second]).then(() => {}));
    expect(run()).toMatchObject({ status: "playing", busy: false, total: LONG_TOTAL });
    vi.advanceTimersByTime(250);
    expect(run().step).toBe(1);
  });

  it("Step does nothing during the pre-run; Step and Play wait for a Seek in flight", async () => {
    useProgram.setState({ program: createLongProgram() });
    const starting = run().run();
    run().stepOnce();
    await settle(starting);
    expect(run()).toMatchObject({ status: "playing", busy: false, step: 0, total: LONG_TOTAL });
    run().pause();

    const seeking = run().seek(LONG_TOTAL - 100);
    run().play();
    run().stepOnce();
    await settle(seeking);
    expect(run()).toMatchObject({ status: "paused", busy: false, step: LONG_TOTAL - 100 });
    run().stepOnce();
    expect(run().step).toBe(LONG_TOTAL - 99);
  });

  it("a new program stops the run and keeps the chosen case", async () => {
    useProgram.setState({ program: fizzbuzz().solution });
    run().selectCase(1);
    await settle(run().run());
    useProgram.setState({ program: { ...fizzbuzz().solution } });
    expect(run()).toMatchObject({ status: "idle", caseIndex: 1 });
  });

  it("a published state is a copy; later steps do not change it", async () => {
    const write = ast.assignTo(ast.item(v("nums"), num(0)), num(9));
    useProgram.setState({
      program: {
        ...program([assign("x", num(1)), assign("x", num(2)), write], { inputs: lists.inputs }),
        challengeId: lists.id,
      },
    });
    await runAndPause();
    await run().seek(2); // enter, write x = 1
    const kept = run().state;
    const list = kept?.frames[0]?.vars.get("nums");
    const items = () => (list && "ref" in list ? kept?.heap.get(list.ref) : undefined);
    expect(kept?.frames[0]?.vars.get("x")).toEqual({ t: "int", v: 1 });
    expect(items()).toEqual({
      type: "list",
      items: [
        { t: "int", v: 4 },
        { t: "int", v: 5 },
      ],
    });
    await run().seek(run().total);
    expect(run().state?.frames[0]?.vars.get("x")).toEqual({ t: "int", v: 2 });
    expect(run().state).not.toBe(kept);
    expect(kept?.frames[0]?.vars.get("x")).toEqual({ t: "int", v: 1 });
    expect(items()).toEqual({
      type: "list",
      items: [
        { t: "int", v: 4 },
        { t: "int", v: 5 },
      ],
    });
  });

  // ------------------------------------------------------------ breakpoint, Skip

  it("Play and Skip pause at each enter of the breakpoint; Play from it moves on", async () => {
    await runAndPause();
    const loop = useProgram.getState().program.main[0];
    const printer = loop?.type === "each" ? loop.body[0] : undefined;
    const arg = printer?.type === "print" ? printer.args[0] : undefined;
    expect(() => run().setBreakpoint(arg?.id ?? null)).toThrow(); // a statement's id only
    run().setBreakpoint(printer?.id ?? null);
    expect(run().breakpoint).toBe(printer?.id);
    run().play();
    vi.advanceTimersByTime(5000);
    expect(run()).toMatchObject({ status: "paused", step: 3 });
    expect(vi.getTimerCount()).toBe(0);
    run().play();
    vi.advanceTimersByTime(5000);
    expect(run()).toMatchObject({ status: "paused", step: 6 });
    await run().skip();
    expect(run()).toMatchObject({ status: "paused", step: 9 });
    await run().skip();
    expect(run()).toMatchObject({ status: "done", step: 10 });
  });

  it("a breakpoint on a loop pauses at its enter and at each of its loop events", async () => {
    await runAndPause();
    run().setBreakpoint(useProgram.getState().program.main[0]?.id ?? null);
    const stops: number[] = [];
    while (run().status !== "done") {
      await run().skip();
      stops.push(run().step);
    }
    expect(stops).toEqual([1, 2, 5, 8, 10]);
  });

  it("Step and Seek ignore the breakpoint; Stop clears it", async () => {
    await runAndPause();
    run().setBreakpoint(useProgram.getState().program.main[0]?.id ?? null);
    await run().seek(6);
    expect(run().step).toBe(6);
    await run().seek(0);
    run().stepOnce();
    run().stepOnce();
    run().stepOnce();
    expect(run()).toMatchObject({ status: "paused", step: 3 });
    run().stop();
    expect(run().breakpoint).toBeNull();
  });

  it("Skip: without a breakpoint it runs to the end and publishes no step between", async () => {
    await runAndPause();
    const steps: number[] = [];
    const unsubscribe = useRun.subscribe((s) => steps.push(s.step));
    await run().skip();
    unsubscribe();
    expect(steps).toEqual([0, 10]);
    expect(run()).toMatchObject({ status: "done", busy: false });
  });

  it("Skip: in batches, status playing and busy; Pause and Seek cancel it", async () => {
    useProgram.setState({ program: createLongProgram() });
    await runAndPause();
    const skipping = run().skip();
    expect(run()).toMatchObject({ status: "playing", busy: true, step: BATCH });
    run().pause();
    await settle(skipping);
    expect(run()).toMatchObject({ status: "paused", busy: false, step: BATCH });
    const again = run().skip();
    const seeking = run().seek(10);
    await settle(Promise.all([again, seeking]).then(() => {}));
    expect(run()).toMatchObject({ status: "paused", busy: false, step: 10 });
  });

  it("a breakpoint on the last statement ends the run as done", async () => {
    const last = exprStmt(num(0));
    useProgram.setState({ program: program([print(str("a")), last]) });
    await runAndPause();
    run().setBreakpoint(last.id);
    await run().skip();
    expect(run()).toMatchObject({ status: "done", step: 3 });
  });

  // ------------------------------------------------------------ marks

  it("a compare marks its statement; a new pass clears every mark in the loop's body", async () => {
    const inner = if_(bin("==", v("i"), num(0)), [print(v("i"))]);
    const outer = if_(bin("<", v("i"), num(1)), [inner]);
    const loop = each("i", range(num(2)), [outer]);
    useProgram.setState({ program: program([loop]) });
    await runAndPause();
    // enter for, loop, enter outer, compare, enter inner, compare, enter print, print, loop, enter outer, compare
    await run().seek(8);
    expect(run().marks).toEqual({ [loop.id]: true, [outer.id]: true, [inner.id]: true });
    expect(Object.keys(run().taken)).toHaveLength(4);
    await run().seek(9);
    expect(run()).toMatchObject({
      pass: 2,
      marks: { [loop.id]: true },
      taken: { [loop.id]: true },
    });
    expect(Object.keys(run().marks)).toHaveLength(1);
    expect(Object.keys(run().taken)).toHaveLength(1);
    await run().seek(11);
    expect(run().marks).toEqual({ [loop.id]: true, [outer.id]: false });
    expect(run().taken).toEqual({ [loop.id]: true, [outer.id]: true });
  });

  it("a loop has passed once its first pass starts, until it is entered again", async () => {
    const loop = each("i", range(num(2)), []);
    const never = each("j", range(num(0)), []);
    useProgram.setState({ program: program([loop, never]) });
    await runAndPause();
    // enter loop, loop, loop, enter never
    await run().seek(1);
    expect(run().passed).toEqual({});
    await run().seek(2);
    expect(run().passed).toEqual({ [loop.id]: true });
    await run().seek(4);
    expect(run().passed).toEqual({ [loop.id]: true });
  });

  it("a diamond is marked by its whole condition, not by a comparison inside it", async () => {
    const negated = if_(ast.not(bin("<", v("i"), num(1))), []);
    const found = if_(v("found"), []);
    useProgram.setState({
      program: program([assign("i", num(0)), negated, assign("found", num(1)), found]),
    });
    await runAndPause();
    // enter, write, enter negated, compare(i < 1: true), compare(not: false), enter, write,
    // enter found, compare(found: true)
    await run().seek(4);
    expect(run().marks).toEqual({});
    // `i < 1` is inside `not`, so its result is no comparison's mark.
    expect(run().comparisons).toEqual({});
    await run().seek(5);
    expect(run().marks).toEqual({ [negated.id]: false });
    await run().seek(9);
    expect(run().marks).toEqual({ [negated.id]: false, [found.id]: true });
  });

  it("a comparison inside a condition keeps its own result beside its diamond", async () => {
    /** The leap year check of `year`, with the ids of its three comparisons. */
    const check = (year: number) => {
      const cond = parseExpr("year % 4 == 0 and year % 100 != 0 or year % 400 == 0");
      const branch = if_(cond, [assign("is_leap", ast.bool(true))]);
      useProgram.setState({ program: program([assign("year", num(year)), branch]) });
      const [mod4 = "", mod100 = "", mod400 = ""] = [...allExprs(cond)]
        .filter((expr) => expr.type === "binop" && (expr.op === "==" || expr.op === "!="))
        .map((expr) => expr.id);
      return { branch, mod4, mod100, mod400 };
    };
    const leap1900 = check(1900);
    await runAndPause();
    // enter, write, enter if, compare ×3, compare(whole: false)
    await run().seek(5);
    expect(run()).toMatchObject({
      marks: {},
      comparisons: { [leap1900.branch.id]: { [leap1900.mod4]: true, [leap1900.mod100]: false } },
    });
    await run().seek(7);
    expect(run().marks).toEqual({ [leap1900.branch.id]: false });
    expect(run().comparisons).toEqual({
      [leap1900.branch.id]: {
        [leap1900.mod4]: true,
        [leap1900.mod100]: false,
        [leap1900.mod400]: false,
      },
    });
    const leap2024 = check(2024);
    await runAndPause();
    // enter, write, enter if, compare ×2, compare(whole: true): `year % 400 == 0` is never checked
    await run().seek(6);
    expect(run().marks).toEqual({ [leap2024.branch.id]: true });
    expect(run().comparisons).toEqual({
      [leap2024.branch.id]: { [leap2024.mod4]: true, [leap2024.mod100]: true },
    });
  });

  it("a comparison's mark is cleared with its diamond's: a new pass, and a while's next check", async () => {
    const inner = if_(parseExpr("i == 0 or i == 5"), []);
    const loop = each("i", range(num(2)), [inner]);
    useProgram.setState({ program: program([loop]) });
    await runAndPause();
    // enter for, loop, enter if, compare(i == 0: true), compare(whole: true), loop
    await run().seek(5);
    expect(Object.keys(run().comparisons[inner.id] ?? {})).toHaveLength(1);
    await run().seek(6);
    expect(run().comparisons).toEqual({});

    const cond = parseExpr("n > 0 and n < 9");
    const again = while_(cond, [assign("n", bin("-", v("n"), num(1)))]);
    useProgram.setState({ program: program([assign("n", num(1)), again]) });
    await runAndPause();
    // enter, write, enter while, compare ×2, compare(whole: true), loop, enter, write,
    // compare(n > 0: false), compare(whole: false)
    await run().seek(9);
    expect(Object.keys(run().comparisons[again.id] ?? {})).toHaveLength(2);
    await run().seek(10);
    expect(run()).toMatchObject({
      marks: {},
      comparisons: { [again.id]: { [cond.type === "binop" ? cond.left.id : ""]: false } },
    });
    expect(Object.keys(run().comparisons[again.id] ?? {})).toHaveLength(1);
    await run().seek(11);
    expect(run().marks).toEqual({ [again.id]: false });
  });

  it("entering a diamond again clears its mark; a while shows its last check when it exits", async () => {
    const loop = while_(bin(">", v("n"), num(0)), [assign("n", bin("-", v("n"), num(1)))]);
    useProgram.setState({ program: program([assign("n", num(1)), loop]) });
    await runAndPause();
    // enter assign, write, enter while, compare(true), loop, enter assign, write, compare(false)
    await run().seek(3);
    expect(run().marks).toEqual({});
    await run().seek(5);
    expect(run()).toMatchObject({ pass: 1, marks: { [loop.id]: true } });
    await run().seek(8);
    expect(run()).toMatchObject({ status: "done", marks: { [loop.id]: false } });
  });

  it("a for that ends loses its mark at the first statement after it", async () => {
    const loop = each("i", range(num(2)), [print(v("i"))]);
    const after = print(str("x"));
    useProgram.setState({ program: program([loop, after]) });
    await runAndPause();
    // enter for, loop, enter print, print, loop, enter print, print, enter after, print
    await run().seek(7);
    expect(run().marks).toEqual({ [loop.id]: true });
    await run().seek(8);
    expect(run()).toMatchObject({ activeId: after.id, marks: {} });
  });

  it("a for left by break loses its mark too; a statement inside keeps it", async () => {
    const exit = if_(bin("==", v("i"), num(1)), [ast.brk()]);
    const loop = each("i", range(num(5)), [exit]);
    const after = print(str("x"));
    useProgram.setState({ program: program([loop, after]) });
    await runAndPause();
    // enter for, loop, enter if, compare(false), loop, enter if, compare(true), enter break,
    // enter after, print
    await run().seek(8);
    expect(run().marks).toEqual({ [loop.id]: true, [exit.id]: true });
    await run().seek(9);
    expect(run().marks).toEqual({ [exit.id]: true });
  });

  // ------------------------------------------------------------ verdict

  it("the chosen case is judged at the end of the run, and only there", async () => {
    useProgram.setState({ program: fizzbuzz().solution });
    run().selectCase(1);
    await runAndPause();
    expect(run().verdict).toBeNull();
    await run().skip();
    expect(run()).toMatchObject({ status: "done", stdout: ["1"], verdict: { status: "pass" } });
    await run().back();
    expect(run()).toMatchObject({ status: "paused", verdict: null });
  });

  it("a wrong output fails, a runtime error is the verdict, and no challenge means no verdict", async () => {
    useProgram.setState({ program: { ...fizzbuzz().solution, main: [print(str("nope"))] } });
    await runAndPause();
    await run().skip();
    const verdict = run().verdict;
    expect(verdict?.status === "fail" && verdict.rows.output[0]).toEqual({
      line: 1,
      actual: "nope",
      expected: "1",
      differs: true,
    });

    const div = bin("/", num(1), num(0));
    useProgram.setState({ program: { ...fizzbuzz().solution, main: [assign("x", div)] } });
    await runAndPause();
    await run().skip();
    expect(run()).toMatchObject({
      status: "error",
      verdict: { status: "error", error: { nodeId: div.id, code: "E_DIV_ZERO" } },
    });

    useProgram.setState({ program: createCountingProgram() });
    await runAndPause();
    await run().skip();
    expect(run()).toMatchObject({ status: "done", verdict: null });
  });

  // ------------------------------------------------------------ cases

  it("a chosen case runs with its values and is judged at the end", async () => {
    useProgram.setState({ program: fizzbuzz().solution });
    run().selectCase(2);
    expect(run().caseIndex).toBe(2);
    await runAndPause();
    await run().skip();
    expect(run().stdout).toEqual(["1", "2", "Fizz"]);
    expect(run().verdict).toMatchObject({ status: "pass" });
  });

  // ------------------------------------------------------------ Watch this case

  it("Watch this case opens paused at the print of the first differing line", async () => {
    const wrong = each("i", range(bin("+", v("n"), num(1))), [print(v("i"))]); // from 0, not 1
    useProgram.setState({ program: { ...fizzbuzz().solution, main: [wrong] } });
    run().selectCase(1);
    await settle(run().run({ watch: true }));
    // enter for, loop, enter print, print "0" against the expected "1"
    expect(run()).toMatchObject({
      status: "paused",
      busy: false,
      step: 4,
      stdout: ["0"],
      difference: { step: 4, line: 1 },
    });
    expect(vi.getTimerCount()).toBe(0);
    await run().seek(0);
    expect(run().difference).toEqual({ step: 4, line: 1 });
    run().stop();
    expect(run().difference).toBeNull();
  });

  it("when no print produced the difference, it opens at the last step of the run", async () => {
    const quiet = each("i", range(num(1), v("n")), [print(v("i"))]); // one pass short: a line is missing
    useProgram.setState({ program: { ...fizzbuzz().solution, main: [quiet] } });
    run().selectCase(2);
    await settle(run().run({ watch: true }));
    expect(run()).toMatchObject({ status: "done", step: 7, total: 7, stdout: ["1", "2"] });
    expect(run().difference).toEqual({ step: 7 });
    expect(run().verdict?.status).toBe("fail");

    await settle(run().run());
    expect(run()).toMatchObject({ status: "playing", difference: null });
  });
});
