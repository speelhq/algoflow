// The `print` block definition: joins the `str()` forms with one space; its `print` event follows
// the events of its expressions.
import { createNodeId } from "@/lang/id";
import type { Value } from "@/lang/types";
import { str } from "@/runtime/values";
import { defineStmt } from "./types";

export const print = defineStmt<"print">({
  key: "print",
  category: "output",
  slots: [{ name: "args", role: "exprs", hint: "values" }],
  create: () => ({ id: createNodeId(), type: "print", args: [] }),
  *run(block, ctx) {
    const values: Value[] = [];
    for (const arg of block.args) values.push(yield* ctx.eval(arg));
    const text = values.map((value) => str(value, ctx.heap)).join(" ");
    ctx.print(text); // before the yield, so `stdout()` is current once the event is seen
    yield { type: "print", nodeId: block.id, text };
    return undefined;
  },
  python: (block, ctx) => [`print(${block.args.map((arg) => ctx.expr(arg)).join(", ")})`],
  notation: () => "print({args})",
  lines: [{ label: "label", notation: "{args}" }],
});
