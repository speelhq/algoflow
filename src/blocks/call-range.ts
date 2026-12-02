// The builtin `range`: the ints from a start up to a stop, the stop left out, by a step, as
// Python's `range` takes its arguments. A loop takes them one at a time; anywhere else they are a
// new list, at most 1,000,000 long (`language.md`, Semantics, Ranges).
import { addToHeap } from "@/lang/data";
import type { Expr, Value } from "@/lang/types";
import type { RunContext } from "./types";
import { defineBuiltin } from "./builtin";

/** The most values a `range` gives outside a loop's values. */
export const RANGE_SIZE_LIMIT = 1_000_000;

type Bounds = { start: number; stop: number; step: number };

/**
 * The start, stop, and step that the arguments give: `E_VALUE` for one that is no int, and
 * `E_RANGE_STEP` for a step of 0.
 */
function toBounds(args: Value[], block: Expr, ctx: RunContext): Bounds {
  const ints = args.map((arg) => (arg.t === "int" ? arg.v : ctx.valueError(block, arg)));
  const [a = 0, b, c = 1] = ints;
  if (c === 0) return ctx.fail(block.id, "E_RANGE_STEP");
  return b === undefined ? { start: 0, stop: a, step: c } : { start: a, stop: b, step: c };
}

/** How many values the bounds give. */
function countValues({ start, stop, step }: Bounds): number {
  return Math.max(0, Math.ceil((stop - start) / step));
}

function* rangeValues(bounds: Bounds): Generator<Value, void, void> {
  const count = countValues(bounds);
  for (let i = 0; i < count; i += 1) yield { t: "int", v: bounds.start + i * bounds.step };
}

export const range = defineBuiltin({
  name: "range",
  category: "basic",
  params: [{ name: "a" }, { name: "b", optional: true }, { name: "c", optional: true }],
  yields: () => "list",
  items: "number",
  entries: [{ name: "", group: "calculate" }],
  evaluate(args, block, ctx) {
    const bounds = toBounds(args, block, ctx);
    const count = countValues(bounds);
    // Building the list emits no event, so the event limit alone would let one `range` hold the
    // page.
    if (count > RANGE_SIZE_LIMIT) return ctx.fail(block.id, "E_RANGE_SIZE", { count });
    return {
      t: "list",
      ref: addToHeap(ctx.heap, { type: "list", items: [...rangeValues(bounds)] }),
    };
  },
  iterate: (args, block, ctx) => rangeValues(toBounds(args, block, ctx)),
});
