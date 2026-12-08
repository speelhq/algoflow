// The arguments of a builtin's or a method's call, which both read from the block definition's
// `params` (blocks.md "Builtin calls", "Methods"): an empty slot for each parameter that isn't
// optional when the block is made, and their values, in order, when it runs.
import type { Expr, Name, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import { createEmptyDraft } from "./draft";
import { expectedArgs, type Param, type RunContext } from "./types";

/** An empty slot for each parameter that isn't optional, as `create()` makes the call. */
export function createArgs(params: readonly Param[]): Expr[] {
  return params.filter((param) => !param.optional).map(() => createEmptyDraft());
}

/** The values of the arguments of a call of `name`, which takes `params`, in order. */
export function* evaluateArgs(
  name: Name,
  params: readonly Param[],
  args: readonly Expr[],
  ctx: RunContext,
): Generator<Event, Value[], void> {
  // Validation reports a wrong count before any run, as it does for a program function.
  const expected = expectedArgs(params, args.length);
  if (expected !== undefined)
    throw new Error(`${name} takes ${expected} arguments, given ${args.length}`);
  const values: Value[] = [];
  for (const arg of args) values.push(yield* ctx.eval(arg));
  return values;
}
