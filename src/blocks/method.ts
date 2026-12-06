// Shared shape of the method blocks (blocks.md "Methods"): key `method:<name>`, the receiver in
// the `obj` slot, which binds as an atom, one `args` slot, positional parameters, and the name
// Python gives it, which the notation writes. One used as a statement declares `statement`, and the
// block menu lists it among the statements of its category, wrapped in an `expr` statement.
import { createNodeId } from "@/lang/id";
import type { Expr, HeapId, Kind, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import { getListItems } from "@/runtime/access";
import type { Category } from "./categories";
import { createEmptyDraft } from "./draft";
import {
  defineExpr,
  expectedArgs,
  givenParams,
  methodKey,
  type BlockDef,
  type Param,
  type RunContext,
  type ValueEntry,
} from "./types";

type Method = Extract<Expr, { type: "method" }>;

/** The list a method runs on: its heap entry's id and its items, which the method may change. */
export type Receiver = { ref: HeapId; items: Value[] };

export type MethodDef = {
  name: string;
  /** The type of value it runs on; any other receiver fails with `E_VALUE`. */
  on: "list";
  category: Category;
  params: Param[];
  /** The block menu lists it as a statement (`blocks.md`, Methods). */
  statement?: true;
  /** The call's kind (`blocks.md`, Kinds). */
  yields?: Kind;
  entries?: readonly ValueEntry[];
  /** Runs on the receiver with the values of the arguments, and gives the call's value. */
  evaluate(
    receiver: Receiver,
    args: Value[],
    block: Method,
    ctx: RunContext,
  ): Generator<Event, Value, void>;
};

/** Argument `i`, which validation and the arity check before `evaluate` guarantee. */
export function getArg(args: readonly Value[], i: number): Value {
  const arg = args[i];
  if (!arg) throw new Error(`no argument ${i}`);
  return arg;
}

export function defineMethod(def: MethodDef): BlockDef {
  return defineExpr<"method">({
    key: methodKey(def.name),
    category: def.category,
    slots: [
      { name: "obj", role: "expr", atom: true },
      { name: "args", role: "exprs" },
    ],
    params: def.params,
    ...(def.statement ? { statement: true } : {}),
    ...(def.yields ? { yields: () => def.yields } : {}),
    ...(def.entries ? { entries: def.entries } : {}),
    callee: (block) => ({
      name: def.name,
      argc: block.type === "method" ? block.args.length : 0,
      family: "method",
    }),
    create: () => ({
      id: createNodeId(),
      type: "method",
      obj: createEmptyDraft(),
      name: def.name,
      args: def.params.filter((param) => !param.optional).map(() => createEmptyDraft()),
    }),
    *run(block, ctx) {
      // Python looks the method up on the receiver before it evaluates the arguments.
      const obj = yield* ctx.eval(block.obj);
      if (obj.t !== def.on) return ctx.valueError(block, obj);
      const items = getListItems(ctx.heap, obj.ref);
      // Validation reports a wrong count before any run.
      const expected = expectedArgs(def.params, block.args.length);
      if (expected !== undefined)
        throw new Error(`${def.name} takes ${expected} arguments, given ${block.args.length}`);
      const args: Value[] = [];
      for (const arg of block.args) args.push(yield* ctx.eval(arg));
      return yield* def.evaluate({ ref: obj.ref, items }, args, block, ctx);
    },
    python: (block, ctx) =>
      `${ctx.slot(block, "obj")}.${def.name}(${block.args.map((arg) => ctx.expr(arg)).join(", ")})`,
    notation: (block) => {
      const given = givenParams(def.params, block.args.length);
      const params = given.map((param) => `{${param.name}}`).join(", ");
      return `{obj}.${def.name}(${params})`;
    },
  });
}
