// The interpreter. Blocks own their semantics; this file
// owns frames, dispatch, counting, limits, and the Runner contract.
import { inputValue, toValue } from "@/lang/data";
import type { Data, Expr, Heap, HeapId, Name, NodeId, Program, Stmt, Value } from "@/lang/types";
import { getBlockDef, registryKey } from "@/blocks/registry";
import type { ExprRunner, RunContext, Signal, StmtRunner } from "@/blocks/types";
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

export function run(program: Program, inputs: Readonly<Record<Name, Data>>, seed: number): Runner {
  const heap: Heap = new Map();
  const frames: Frame[] = [{ routine: "main", vars: new Map() }];
  const random = createRandom(seed);
  const stdout: string[] = [];
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));

  const top = (): Frame => {
    const frame = frames[frames.length - 1];
    if (!frame) throw new Error("no frame");
    return frame;
  };

  const ctx: RunContext = {
    program,
    heap,
    *eval(expr: Expr) {
      const def = getBlockDef(registryKey(expr));
      return yield* (def.run as ExprRunner)(expr, ctx);
    },
    *exec(body: Stmt[]) {
      for (const stmt of body) {
        yield { type: "enter", nodeId: stmt.id };
        const def = getBlockDef(registryKey(stmt));
        const signal: Signal = yield* (def.run as StmtRunner)(stmt, ctx);
        if (signal) return signal;
      }
      return undefined;
    },
    *iterate(values, loop) {
      const def = getBlockDef(registryKey(values));
      if (def.iterate) return yield* def.iterate(values, ctx);
      const value = yield* ctx.eval(values);
      // oxlint-disable-next-line no-misused-spread -- Python takes code points, as the spread does
      if (value.t === "str") return [...value.v].map((v): Value => ({ t: "str", v })).values();
      if (value.t !== "list") return ctx.valueError(loop, value);
      return listItems(heap, value.ref);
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
        // A loop variable is visible after its loop yet unbound when the loop ran no iteration.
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
      frames.push({ routine: def.id, callNodeId: nodeId, vars });
      yield { type: "call", nodeId, fn, args };
      const signal = yield* ctx.exec(def.body);
      const value: Value = signal?.type === "return" ? signal.value : { t: "none" };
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

  const main = ctx.exec(program.main);
  let events = 0;
  let loops = 0;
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
          finished = { type: "done", events, loops };
          return finished;
        }
        const event: Event = result.value;
        events += 1;
        if (event.type === "loop") loops += 1;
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
