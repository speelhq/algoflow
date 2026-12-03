// The `return` block definition: `return <value>` / `return`; no value → None.
import { createNodeId } from "@/lang/id";
import { defineStmt } from "./types";

export const returnStmt = defineStmt<"return">({
  key: "return",
  category: "function",
  requires: "function",
  flow: { jump: "end" },
  slots: [{ name: "value", role: "expr", hint: "value", optional: true }],
  create: () => ({ id: createNodeId(), type: "return" }),
  *run(block, ctx) {
    const value = block.value ? yield* ctx.eval(block.value) : { t: "none" as const };
    return { type: "return", value };
  },
  python: (block, ctx) => [block.value ? `return ${ctx.expr(block.value)}` : "return"],
  // With no value its slot draws nothing (`return`).
  notation: () => "return {value}",
  lines: [{ label: "label", notation: "{value}" }],
});
