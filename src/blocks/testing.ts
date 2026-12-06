// Builders and runners shared by tests. Ids are deterministic (t00000000001 …).
import { toData } from "@/lang/data";
import { toFlowGraph } from "@/lang/flow";
import { dataKind } from "@/lang/kinds";
import type {
  BinOp,
  ChartNodeId,
  FlowGraph,
  Routine,
  Data,
  Expr,
  FunctionDef,
  InputDecl,
  NodeId,
  Program,
  Stmt,
  Value,
} from "@/lang/types";
import { isDone } from "@/runtime/outcome";
import { isVisited, run } from "@/runtime/run";
import type { Done, Event, State } from "@/runtime/types";
import { createEmptyDraft, getBlockDef } from "./registry";

let counter = 0;

export function createTestId(): NodeId {
  counter += 1;
  return `t${String(counter).padStart(11, "0")}`;
}

export const ast = {
  empty: (): Expr => ({ ...createEmptyDraft(), id: createTestId() }),
  draft: (text: string): Expr => ({ id: createTestId(), type: "draft", text }),
  num: (value: number, raw = String(value)): Expr => ({
    id: createTestId(),
    type: "num",
    value,
    float: /[.eE]/.test(raw),
    raw,
  }),
  float: (value: number, raw?: string): Expr => ({
    id: createTestId(),
    type: "num",
    value,
    float: true,
    raw: raw ?? (Number.isInteger(value) ? `${value}.0` : String(value)),
  }),
  str: (value: string): Expr => ({ id: createTestId(), type: "str", value }),
  bool: (value: boolean): Expr => ({ id: createTestId(), type: "bool", value }),
  none: (): Expr => ({ id: createTestId(), type: "none" }),
  v: (name: string): Expr => ({ id: createTestId(), type: "var", name }),
  bin: (op: BinOp, left: Expr, right: Expr): Expr => ({
    id: createTestId(),
    type: "binop",
    op,
    left,
    right,
  }),
  neg: (operand: Expr): Expr => ({ id: createTestId(), type: "unop", op: "neg", operand }),
  not: (operand: Expr): Expr => ({ id: createTestId(), type: "unop", op: "not", operand }),
  list: (...items: Expr[]): Expr => ({ id: createTestId(), type: "list", items }),
  item: (list: Expr, index: Expr): Expr => ({ id: createTestId(), type: "index", list, index }),
  call: (fn: string, ...args: Expr[]): Expr => ({ id: createTestId(), type: "call", fn, args }),
  method: (obj: Expr, name: string, ...args: Expr[]): Expr => ({
    id: createTestId(),
    type: "method",
    obj,
    name,
    args,
  }),

  assign: (name: string, value: Expr): Stmt => ({
    id: createTestId(),
    type: "assign",
    target: { id: createTestId(), type: "var", name },
    value,
  }),
  assignTo: (target: Expr, value: Expr): Extract<Stmt, { type: "assign" }> => ({
    id: createTestId(),
    type: "assign",
    target,
    value,
  }),
  print: (...args: Expr[]): Stmt => ({ id: createTestId(), type: "print", args }),
  swap: (a: Expr, b: Expr): Stmt => ({ id: createTestId(), type: "swap", a, b }),
  del: (target: Expr): Stmt => ({ id: createTestId(), type: "delete", target }),
  exprStmt: (expr: Expr): Stmt => ({ id: createTestId(), type: "expr", expr }),
  if_: (cond: Expr, then: Stmt[], else_: Stmt[] = []): Stmt => ({
    id: createTestId(),
    type: "if",
    cond,
    then,
    else: else_,
  }),
  /** `range(<args>)`, the values of a count loop. */
  range: (...args: Expr[]): Expr => ({ id: createTestId(), type: "call", fn: "range", args }),
  each: (variable: string, values: Expr, body: Stmt[]): Stmt => ({
    id: createTestId(),
    type: "each",
    var: { id: createTestId(), type: "var", name: variable },
    values,
    body,
  }),
  eachTo: (target: Expr, values: Expr, body: Stmt[]): Extract<Stmt, { type: "each" }> => ({
    id: createTestId(),
    type: "each",
    var: target,
    values,
    body,
  }),
  while_: (cond: Expr, body: Stmt[]): Stmt => ({ id: createTestId(), type: "while", cond, body }),
  brk: (): Stmt => ({ id: createTestId(), type: "break" }),
  cont: (): Stmt => ({ id: createTestId(), type: "continue" }),
  ret: (value?: Expr): Stmt =>
    value ? { id: createTestId(), type: "return", value } : { id: createTestId(), type: "return" },

  program: (
    main: Stmt[],
    opts: { inputs?: InputDecl[]; functions?: FunctionDef[]; title?: string } = {},
  ): Program => ({
    version: 2,
    title: opts.title ?? "test",
    inputs: opts.inputs ?? [],
    classes: [],
    functions: opts.functions ?? [],
    main,
  }),
};

/** The `hint` of each `expr`, `target`, and `exprs` slot of block definition `key`, in slot order. */
export function hints(key: string): Array<string | undefined> {
  return getBlockDef(key)
    .slots.filter((slot) => slot.role === "expr" || slot.role === "target" || slot.role === "exprs")
    .map((slot) => ("hint" in slot ? slot.hint : undefined));
}

/** A program of `main` declaring one input per value, of that value's kind, and the values. */
export function createProgramWithInputs(
  values: Record<string, Data>,
  main: Stmt[],
  opts: { functions?: FunctionDef[] } = {},
): { program: Program; inputs: Record<string, Data> } {
  const inputs = Object.entries(values).map(([name, value]) => ({ name, kind: dataKind(value) }));
  return { program: ast.program(main, { ...opts, inputs }), inputs: values };
}

export type RunResult = {
  events: Event[];
  done: Done;
  stdout: string[];
  state: State;
  draws: number[];
};

/** Runs to completion and returns everything the Runner produced. */
export function runAll(prog: Program, inputs: Record<string, Data> = {}, seed = 1): RunResult {
  const runner = run(prog, inputs, seed);
  const events: Event[] = [];
  for (;;) {
    const next = runner.next();
    if (isDone(next)) {
      return {
        events,
        done: next,
        stdout: runner.stdout(),
        state: runner.state(),
        draws: runner.draws(),
      };
    }
    events.push(next);
    if (events.length > 10_000_000) throw new Error("runaway test program");
  }
}

/** Main-frame variable as Data (after a completed run). */
export function varData(result: RunResult, name: string): Data {
  const frame = result.state.frames[0];
  const value = frame?.vars.get(name);
  if (!value) throw new Error(`no variable ${name}`);
  return toData(value, result.state.heap);
}

function varValue(result: RunResult, name: string): Value {
  const value = result.state.frames[0]?.vars.get(name);
  if (!value) throw new Error(`no variable ${name}`);
  return value;
}

/** Evaluates one expression through `result = <expr>` and returns its Data and the expression's events. */
export function evalExpr(
  expr: Expr,
  values: Record<string, Data> = {},
): { data: Data; value: Value; events: Event[]; done: Done } {
  const made = createProgramWithInputs(values, [ast.assign("result", expr)]);
  const result = runAll(made.program, made.inputs);
  const events = result.events.filter((e) => e.type !== "visit" && e.type !== "write");
  if (result.done.type === "error")
    return { data: null, value: { t: "none" }, events, done: result.done };
  return {
    data: varData(result, "result"),
    value: varValue(result, "result"),
    events,
    done: result.done,
  };
}

/** The passes of the run's loops over values: each `next` that takes a value. */
export function countPasses(events: Event[]): number {
  return events.filter((event) => event.type === "next" && event.value !== undefined).length;
}

export function eventTypes(events: Event[]): string[] {
  return events.map((e) => e.type);
}

/** Whether a run at `from` reaches `to` along the edges of `graph`, through chart nodes it doesn't visit. */
function isReached(graph: FlowGraph, from: ChartNodeId, to: ChartNodeId): boolean {
  const seen = new Set<ChartNodeId>();
  const ahead = [from];
  for (let at = ahead.pop(); at !== undefined; at = ahead.pop()) {
    for (const edge of graph.edges) {
      if (edge.from !== at || seen.has(edge.to)) continue;
      if (edge.to === to) return true;
      seen.add(edge.to);
      const node = graph.nodes[edge.to];
      if (node && !isVisited(node)) ahead.push(edge.to);
    }
  }
  return false;
}

/**
 * The first visit of `events` that its frame's chart node before it doesn't reach along the edges
 * of the routine's flow graph, as `<routine>: <from> → <to>`; undefined when every visit is
 * reached (`interpreter.md`, Verification).
 */
export function findVisitOffGraph(program: Program, events: readonly Event[]): string | undefined {
  const routines = new Map(program.functions.map((fn) => [fn.name, fn.id]));
  const frames: Array<{ routine: Routine; at: ChartNodeId }> = [{ routine: "main", at: 0 }];
  for (const event of events) {
    const frame = frames.at(-1);
    if (!frame) return "no frame";
    const graph = toFlowGraph(program, frame.routine);
    const end = graph.nodes.length - 1;
    if (event.type === "call") frames.push({ routine: routines.get(event.fn) ?? event.fn, at: 0 });
    if (event.type === "return") {
      if (!isReached(graph, frame.at, end)) return `${frame.routine}: ${frame.at} → End`;
      frames.pop();
    }
    if (event.type !== "visit") continue;
    if (!isReached(graph, frame.at, event.node))
      return `${frame.routine}: ${frame.at} → ${event.node}`;
    frame.at = event.node;
  }
  return undefined;
}
