// The `each` block definition, the loop over values, as Python's `for`: its values evaluated once,
// then at each pass the next value stored at its target's place, found again, and a `loop` event
// that carries the place. The application names its variable, from `i` over a range and from `x`
// over anything else (`blocks.md`, Slots), and the block menu offers it as two loops.
import { createNodeId } from "@/lang/id";
import type { Expr, Name } from "@/lang/types";
import { defineStmt } from "./types";
import { createEmptyDraft } from "./draft";
import { createVariable } from "./var";

/** A count loop's variable names: `i`, `j`, `k`, and the letters after `k`. */
const COUNT_NAMES: readonly [Name, ...Name[]] = ["i", "j", "k", ..."lmnopqrstuvwxyz".split("")];
/** The variable names of a loop over anything else: `x`, `y`, `z`, and the letters before `x`. */
const ITEM_NAMES: readonly [Name, ...Name[]] = [
  "x",
  "y",
  "z",
  ..."wvutsrqponmlkjihgfedcba".split(""),
];

/** Whether the values are a `range(...)` call, whose values count. */
const isRange = (values: Expr) => values.type === "call" && values.fn === "range";

/** A loop of the first of `names` over `values`. */
function createLoop(names: readonly [Name, ...Name[]], values: Expr) {
  return {
    id: createNodeId(),
    type: "each" as const,
    var: createVariable(names[0]),
    values,
    body: [],
  };
}

/** A count loop: its values a `range` call with no argument, as a choice of `range` writes it. */
const createCountLoop = () =>
  createLoop(COUNT_NAMES, { id: createNodeId(), type: "call", fn: "range", args: [] });

export const each = defineStmt<"each">({
  key: "each",
  category: "control",
  chart: { each: { var: "var", values: "values", body: "body" } },
  slots: [
    { name: "var", role: "target", hint: "variable", binds: true, names: true },
    { name: "values", role: "expr", hint: "values", iterated: true },
    { name: "body", role: "body" },
  ],
  names: (block) => (isRange(block.values) ? COUNT_NAMES : ITEM_NAMES),
  menu: [
    { name: "count", create: createCountLoop },
    { name: "list", create: () => createLoop(ITEM_NAMES, createEmptyDraft()) },
  ],
  create: createCountLoop,
  *run(block, ctx) {
    const values = yield* ctx.iterate(block.values, block);
    for (let next = values.next(); next.done !== true; next = values.next()) {
      // Python assigns its target at each pass, so the place is found again.
      const ref = yield* ctx.locate(block.var, block.id);
      ctx.save(ref, next.value);
      yield { type: "loop", nodeId: block.id, ref, value: next.value };
      const signal = yield* ctx.exec(block.body);
      if (signal?.type === "break") break;
      if (signal?.type === "return") return signal;
    }
    return undefined;
  },
  python: (block, ctx) => [
    `for ${ctx.expr(block.var)} in ${ctx.slot(block, "values")}:`,
    ctx.region(block.body),
  ],
  notation: () => "for {var} in {values}",
  lines: [{ label: "label", notation: "{var} in {values}" }],
});
