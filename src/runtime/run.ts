// The interpreter. Blocks own their semantics; this file owns the walk of each routine's flow
// graph, frames, dispatch, counting, limits, and the Runner contract.
import { inputValue, toValue } from "@/lang/data";
import { toFlowGraph } from "@/lang/flow";
import { blocksById } from "@/lang/scope";
import type {
  ChartNode,
  ChartNodeId,
  Data,
  Expr,
  FlowEdge,
  FlowGraph,
  Heap,
  HeapId,
  Name,
  NodeId,
  Program,
  Routine,
  Stmt,
  Value,
} from "@/lang/types";
import { findCondition, findVariableName, isExpr } from "@/lang/walk";
import { getBlockDef, registryKey } from "@/blocks/registry";
import type { ExprRunner, RunContext, StmtRunner } from "@/blocks/types";
import { decide } from "./condition";
import { RuntimeFailure } from "./errors";
import { createRandom } from "./random";
import { setValueAt, valueAt } from "./refs";
import { getHeapEntry, typeName } from "./values";
import type { Done, Event, Frame, Runner, RuntimeCode } from "./types";

export const EVENT_LIMIT = 1_000_000;

const CALL_DEPTH_LIMIT = 200;

/** The items of the list at `ref`, its length read at each one, so a change in a loop changes the passes. */
function* listItems(heap: Heap, ref: HeapId): Generator<Value, void, void> {
  for (let i = 0; ; i += 1) {
    const entry = getHeapEntry(heap, ref);
    const item = entry.type === "list" ? entry.items[i] : undefined;
    if (item === undefined) return;
    yield item;
  }
}

/** Whether the runner emits a `visit` at a chart node: not at a junction, a terminal, or an input. */
export function isVisited(node: ChartNode): boolean {
  return (
    node.part === "stmt" || node.part === "cond" || node.part === "check" || node.part === "take"
  );
}

/** The expression that slot `slot` of `block` holds. */
function getSlotExpr(block: Stmt, slot: string): Expr {
  const value = (block as unknown as Record<string, unknown>)[slot];
  if (!isExpr(value)) throw new Error(`${block.id} holds no expression in ${slot}`);
  return value;
}

/** A loop over values' slots that hold its values and its target (`blocks.md`, Flow). */
function getEachSlots(block: Stmt): { values: Expr; target: Expr } {
  const flow = getBlockDef(registryKey(block)).flow;
  if (!flow || !("each" in flow)) throw new Error(`${block.id} is no loop over values`);
  return {
    values: getSlotExpr(block, flow.each.values),
    target: getSlotExpr(block, flow.each.var),
  };
}

/** The variable that a loop over values takes its values into, or none for another loop or target. */
function findLoopVariable(block: Stmt): Name | undefined {
  const flow = getBlockDef(registryKey(block)).flow;
  return flow && "each" in flow ? findVariableName(getSlotExpr(block, flow.each.var)) : undefined;
}

export function run(program: Program, inputs: Readonly<Record<Name, Data>>, seed: number): Runner {
  const heap: Heap = new Map();
  const frames: Frame[] = [{ routine: "main", vars: new Map() }];
  const random = createRandom(seed);
  const stdout: string[] = [];
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  const blocks = blocksById(program);

  const top = (): Frame => {
    const frame = frames[frames.length - 1];
    if (!frame) throw new Error("no frame");
    return frame;
  };

  const getStmt = (id: NodeId | null): Stmt => {
    const block = id === null ? undefined : blocks.get(id);
    if (!block || getBlockDef(registryKey(block)).shape !== "stmt")
      throw new Error(`${String(id)} is no statement`);
    return block as Stmt;
  };

  /**
   * The values that `loop` takes from `values`, one at a time: a builtin's `iterate`, a list's
   * items read live, or a text's characters; `E_VALUE` for any other value (`language.md`,
   * Semantics, Loops).
   */
  function* iterate(values: Expr, loop: Stmt): Generator<Event, Iterator<Value>, void> {
    const def = getBlockDef(registryKey(values));
    if (def.iterate) return yield* def.iterate(values, ctx);
    const value = yield* ctx.eval(values);
    // oxlint-disable-next-line no-misused-spread -- Python takes code points, as the spread does
    if (value.t === "str") return [...value.v].map((v): Value => ({ t: "str", v })).values();
    if (value.t !== "list") return ctx.valueError(loop, value);
    return listItems(heap, value.ref);
  }

  /** Each routine's flow graph and the edges out of each chart node, built once per run. */
  const graphs = new Map<Routine, { graph: FlowGraph; out: Map<ChartNodeId, FlowEdge[]> }>();
  const getRoutineGraph = (routine: Routine) => {
    const known = graphs.get(routine);
    if (known) return known;
    const graph = toFlowGraph(program, routine);
    const out = new Map<ChartNodeId, FlowEdge[]>();
    for (const edge of graph.edges) out.set(edge.from, [...(out.get(edge.from) ?? []), edge]);
    const built = { graph, out };
    graphs.set(routine, built);
    return built;
  };

  /**
   * Walks the flow graph of `routine` from `Start` to `End` (`interpreter.md`, Runner, Walking the
   * flow graph), and gives the value that a `return` gave, or `None`.
   */
  function* walk(routine: Routine): Generator<Event, Value, void> {
    const { graph, out } = getRoutineGraph(routine);
    /** The values of each loop under way in this frame, by its check. */
    const loops = new Map<ChartNodeId, Iterator<Value>>();
    let value: Value = { t: "none" };
    /** The value that the last check took, which its take stores. */
    let took: Value | undefined;
    let at: ChartNodeId = 0;
    /** A back edge led here since the last visit, through the junctions on the way. */
    let back = false;
    for (;;) {
      const node = graph.nodes[at];
      if (!node) throw new Error(`no chart node ${at}`);
      if (node.part === "end") return value;
      let answer: boolean | undefined;
      if (isVisited(node)) {
        const block = getStmt(node.block);
        yield { type: "visit", node: node.id, nodeId: block.id };
        switch (node.part) {
          case "stmt": {
            const effect = getBlockDef(registryKey(block)).run as StmtRunner | undefined;
            const given = effect ? yield* effect(block, ctx) : undefined;
            if (given !== undefined) value = given;
            break;
          }
          case "cond": {
            const condition = findCondition(block);
            if (!condition) throw new Error(`${block.id} has no condition`);
            answer = yield* decide(condition.expr, ctx);
            break;
          }
          case "check": {
            // A visit along a back edge continues the loop; any other enters it anew.
            if (!back) loops.set(node.id, yield* iterate(getEachSlots(block).values, block));
            const next = loops.get(node.id)?.next();
            if (!next) throw new Error(`loop ${node.id} was never entered`);
            took = next.done === true ? undefined : next.value;
            yield took === undefined
              ? { type: "next", nodeId: block.id }
              : { type: "next", nodeId: block.id, value: took };
            answer = took !== undefined;
            break;
          }
          case "take": {
            if (took === undefined) throw new Error(`take ${node.id} has no value`);
            // Python assigns its target at each pass, so the place is found again.
            yield* ctx.store(getEachSlots(block).target, took, block.id);
            break;
          }
        }
      }
      // The loop's variable is visible only inside the loop (`language.md`, Scope, Visibility),
      // and its exit is where its `No` and every `break` leave it.
      if (node.part === "exit") {
        const name = findLoopVariable(getStmt(node.block));
        if (name !== undefined) top().vars.delete(name);
      }
      const edges = out.get(node.id) ?? [];
      const label = answer === undefined ? undefined : answer ? "yes" : "no";
      const edge = edges.find((each) => each.label === label);
      if (!edge) throw new Error(`no edge out of chart node ${node.id}`);
      back = (back && !isVisited(node)) || edge.back === true;
      at = edge.to;
    }
  }

  const ctx: RunContext = {
    program,
    heap,
    *eval(expr: Expr) {
      const def = getBlockDef(registryKey(expr));
      return yield* (def.run as ExprRunner)(expr, ctx);
    },
    *locate(target, at) {
      const def = getBlockDef(registryKey(target));
      if (!def.locate) throw new Error(`${def.key} is no target`);
      return yield* def.locate(target, ctx, at);
    },
    *read(target, at) {
      const ref = yield* ctx.locate(target, at);
      const value = valueAt(ref, top().vars, heap);
      if ("var" in ref) {
        if (value === undefined) return ctx.fail(at, "E_UNDEFINED", { name: ref.var });
        return { ref, value };
      }
      // `locate` checked an item's position, so the place holds a value.
      if (value === undefined) throw new Error(`no value at ${JSON.stringify(ref)}`);
      yield { type: "read", nodeId: target.id, refs: [ref] };
      return { ref, value };
    },
    save(ref, value) {
      setValueAt(ref, value, top().vars, heap);
    },
    *store(target, value, at) {
      const ref = yield* ctx.locate(target, at);
      ctx.save(ref, value);
      yield { type: "write", nodeId: at, ref, value };
    },
    *call(fn, args, nodeId) {
      const def = functions.get(fn);
      if (!def) throw new Error(`unknown function ${fn}`);
      // Validation reports a wrong count before any run, as it reports an unknown function.
      if (def.params.length !== args.length)
        throw new Error(`${fn} takes ${def.params.length} arguments, given ${args.length}`);
      // The stack holds at most CALL_DEPTH_LIMIT frames, `main` included.
      if (frames.length >= CALL_DEPTH_LIMIT) ctx.fail(nodeId, "E_RECURSION");
      const vars = new Map<Name, Value>();
      for (const [i, param] of def.params.entries()) {
        const arg = args[i];
        if (arg) vars.set(param, arg);
      }
      // The `call` comes before the frame and the `return` before its pop, so the step that ends
      // at either holds the frame of the chart it shows (`interpreter.md`, Runner, Calls).
      yield { type: "call", nodeId, fn, args };
      frames.push({ routine: def.id, callNodeId: nodeId, vars });
      const value = yield* walk(def.id);
      yield { type: "return", nodeId, fn, value };
      frames.pop();
      return value;
    },
    fail(nodeId: NodeId, code: RuntimeCode, params = {}) {
      throw new RuntimeFailure(nodeId, code, params);
    },
    // The operation is named by the block's registry key; a message writes its label.
    valueError(block, value) {
      return ctx.fail(block.id, "E_VALUE", { op: registryKey(block), type: typeName(value) });
    },
    textError(block, text) {
      return ctx.fail(block.id, "E_NUMBER_TEXT", { op: registryKey(block), text });
    },
    random: {
      int: (a, b) => random.int(a, b),
    },
    print(line) {
      stdout.push(line);
    },
  };

  // Inputs are the first main-level variables, in declaration order, valued by the case.
  for (const input of program.inputs) {
    top().vars.set(input.name, toValue(inputValue(inputs, input.name), heap));
  }

  const main = walk("main");
  let events = 0;
  let visits = 0;
  let lastNodeId: NodeId = program.main[0]?.id ?? "";
  let finished: Done | undefined;

  return {
    next() {
      if (finished) return finished;
      if (events >= EVENT_LIMIT) {
        finished = {
          type: "error",
          error: { nodeId: lastNodeId, code: "E_EVENT_LIMIT", params: {} },
          events,
        };
        return finished;
      }
      try {
        const result = main.next();
        if (result.done) {
          finished = { type: "done", events, visits };
          return finished;
        }
        const event: Event = result.value;
        events += 1;
        if (event.type === "visit") visits += 1;
        lastNodeId = event.nodeId;
        return event;
      } catch (error) {
        if (error instanceof RuntimeFailure) {
          finished = { type: "error", error: error.error, events };
          return finished;
        }
        throw error;
      }
    },
    state: () => ({ frames, heap }),
    stdout: () => [...stdout],
    draws: () => random.draws(),
  };
}
