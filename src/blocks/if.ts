// The `if` block definition: `if <cond>:` … `elif`/`else:` (else omitted when empty; empty region → pass).
import { createNodeId } from "@/lang/id";
import { decide } from "@/runtime/condition";
import type { Stmt } from "@/lang/types";
import { defineStmt, type EmitContext, type PyLine } from "./types";
import { createEmptyDraft } from "./draft";

/**
 * The lines of `block` headed by `keyword`. An `else` region that holds exactly one `if` writes it
 * as `elif` at this indentation (`emitter.md`, Block definitions).
 */
function clauses(
  block: Extract<Stmt, { type: "if" }>,
  keyword: "if" | "elif",
  ctx: EmitContext,
): PyLine[] {
  const [only, ...rest] = block.else;
  const tail: PyLine[] =
    only?.type === "if" && rest.length === 0
      ? [{ stmt: only, lines: clauses(only, "elif", ctx) }]
      : block.else.length > 0
        ? ["else:", ctx.region(block.else)]
        : [];
  return [`${keyword} ${ctx.expr(block.cond)}:`, ctx.region(block.then), ...tail];
}

export const ifStmt = defineStmt<"if">({
  key: "if",
  category: "control",
  chart: { branch: { cond: "cond", yes: "then", no: "else" } },
  slots: [
    { name: "cond", role: "expr", hint: "condition" },
    { name: "then", role: "body" },
    { name: "else", role: "body" },
  ],
  create: () => ({
    id: createNodeId(),
    type: "if",
    cond: createEmptyDraft(),
    then: [],
    else: [],
  }),
  *run(block, ctx) {
    const yes = yield* decide(block.cond, ctx);
    return yield* ctx.exec(yes ? block.then : block.else);
  },
  python: (block, ctx) => clauses(block, "if", ctx),
  notation: () => "{cond}",
  lines: [{ label: "line.condition", notation: "{cond}" }],
});
