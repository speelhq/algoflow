// Shared shape of the builtin call blocks (blocks.md "Builtin calls"): key `call:<name>`,
// one `args` slot, positional parameters, the argument counts of `expectedArgs`, and the
// name Python gives it, which the notation writes and a value line takes as its keys; one of
// a module is called through the module in Python (`random.randint`) and imports it. One that a
// loop takes one value at a time (`range`) is a list anywhere else, as the run holds it, so the
// emitter writes it in `list()` outside an `iterated` slot (`emitter.md`, Block definitions).
import { createNodeId } from "@/lang/id";
import type { Expr, Kind, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import {
  builtinKey,
  defineExpr,
  expectedArgs,
  type ValueEntry,
  type BlockDef,
  type Param,
  type RunContext,
} from "./types";
import type { Category } from "./categories";
import { createEmptyDraft } from "./draft";

export type BuiltinDef = {
  name: string;
  category: Category;
  params: Param[];
  /** The module Python calls it through (`random.randint`), which the emitted file imports. */
  module?: "random";
  /** The call's kind, given its arguments. */
  yields?: (args: Expr[], findKind: (expr: Expr) => Kind | undefined) => Kind | undefined;
  entries?: readonly ValueEntry[];
  /** The kind of each value that a loop takes from it. */
  items?: Kind;
  evaluate(args: Value[], block: Call, ctx: RunContext): Value;
  /** Its values one at a time, for a loop that takes them so. */
  iterate?: (args: Value[], block: Call, ctx: RunContext) => Iterator<Value>;
};

type Call = Extract<Expr, { type: "call" }>;

/** The values of the arguments of a call of `def`, in order. */
function* evaluateArgs(
  def: BuiltinDef,
  block: Call,
  ctx: RunContext,
): Generator<Event, Value[], void> {
  // Validation reports a wrong count before any run, as it does for a program function.
  const expected = expectedArgs(def.params, block.args.length);
  if (expected !== undefined)
    throw new Error(`${def.name} takes ${expected} arguments, given ${block.args.length}`);
  const values: Value[] = [];
  for (const arg of block.args) values.push(yield* ctx.eval(arg));
  return values;
}

export function defineBuiltin(def: BuiltinDef): BlockDef {
  const { iterate } = def;
  const callee = def.module ? `${def.module}.${def.name}` : def.name;
  return defineExpr<"call">({
    key: builtinKey(def.name),
    category: def.category,
    slots: [{ name: "args", role: "exprs" }],
    params: def.params,
    callee: (block) => ({
      name: def.name,
      argc: block.type === "call" ? block.args.length : 0,
      family: "builtin",
    }),
    ...(def.module ? { aliases: [callee], imports: def.module } : {}),
    ...(def.entries
      ? { entries: def.entries.map((entry) => ({ ...entry, typed: def.name })) }
      : {}),
    ...(def.yields ? { yields: (block, findKind) => def.yields?.(block.args, findKind) } : {}),
    create: () => ({
      id: createNodeId(),
      type: "call",
      fn: def.name,
      args: def.params.filter((param) => !param.optional).map(() => createEmptyDraft()),
    }),
    ...(def.items ? { items: def.items } : {}),
    *run(block, ctx) {
      return def.evaluate(yield* evaluateArgs(def, block, ctx), block, ctx);
    },
    ...(iterate
      ? {
          *iterate(block, ctx) {
            return iterate(yield* evaluateArgs(def, block, ctx), block, ctx);
          },
        }
      : {}),
    python: (block, ctx) => {
      const text = `${callee}(${block.args.map((arg) => ctx.expr(arg)).join(", ")})`;
      return iterate && !ctx.iterated ? `list(${text})` : text;
    },
    notation: (block) => {
      // An optional parameter is written only when its argument is given.
      const given = def.params.filter((param, i) => !param.optional || i < block.args.length);
      return `${def.name}(${given.map((param) => `{${param.name}}`).join(", ")})`;
    },
  });
}
