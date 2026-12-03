// The `each` block definition, the loop over values, as Python's `for`: a check that takes the next
// of its values and a take that stores it at its target, which the runner walks (`blocks.md`, Flow).
// The application names its variable, from `i` over a range and from `x` over anything else
// (`blocks.md`, Slots), and the block menu offers it as two loops.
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
  flow: { each: { var: "var", values: "values", body: "body" } },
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
  python: (block, ctx) => [
    `for ${ctx.expr(block.var)} in ${ctx.slot(block, "values")}:`,
    ctx.region(block.body),
  ],
  notation: () => "for {var} in {values}",
  lines: [{ label: "label", notation: "{var} in {values}" }],
});
