// The `while` block definition: a diamond that checks its condition before each pass (`blocks.md`, Flow).
import { createNodeId } from "@/lang/id";
import { defineStmt } from "./types";
import { createEmptyDraft } from "./draft";

export const whileStmt = defineStmt<"while">({
  key: "while",
  category: "control",
  flow: { loop: { cond: "cond", body: "body" } },
  slots: [
    { name: "cond", role: "expr", hint: "condition" },
    { name: "body", role: "body" },
  ],
  create: () => ({ id: createNodeId(), type: "while", cond: createEmptyDraft(), body: [] }),
  python: (block, ctx) => [`while ${ctx.expr(block.cond)}:`, ctx.region(block.body)],
  notation: () => "{cond}",
  lines: [{ label: "line.condition", notation: "{cond}" }],
});
