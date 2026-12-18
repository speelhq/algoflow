// The `unop` block definition: `-x` and `not x`.
import { createNodeId } from "@/lang/id";
import type { Expr } from "@/lang/types";
import { PRECEDENCE } from "@/python/precedence";
import { isNumber, makeNumber, isTruthy, typeName } from "@/runtime/values";
import { defineExpr } from "./types";
import { createEmptyDraft } from "./draft";

type Unop = Extract<Expr, { type: "unop" }>;

/** Each operator with its precedence. */
const OPS: Record<Unop["op"], number> = { neg: PRECEDENCE.unary, not: PRECEDENCE.not };

const unopPrecedence = (block: Unop) => OPS[block.op];

export const unop = defineExpr<"unop">({
  key: "unop",
  category: "basic",
  slots: [
    { name: "op", role: "operator" },
    { name: "operand", role: "expr", side: "right" },
  ],
  precedence: (block) => unopPrecedence(block as Unop),
  create: () => ({ id: createNodeId(), type: "unop", op: "neg", operand: createEmptyDraft() }),
  fieldsError: (fields) =>
    typeof fields.op === "string" && Object.hasOwn(OPS, fields.op)
      ? undefined
      : { field: "op", message: "expected a known operator" },
  *run(block, ctx) {
    const value = yield* ctx.eval(block.operand);
    if (block.op === "not") return { t: "bool", v: !isTruthy(value, ctx.heap) };
    if (!isNumber(value)) return ctx.fail(block.id, "E_OPERAND", { type: typeName(value) });
    // `-x` keeps the sign rules of Python: `-(0.0)` is `-0.0`; ints have no negative zero.
    return makeNumber(-value.v, value.t === "float");
  },
  python: (block, ctx) => {
    const operand = ctx.slot(block, "operand");
    return block.op === "neg" ? `-${operand}` : `not ${operand}`;
  },
  notation: (block) => (block.op === "not" ? "not {operand}" : "-{operand}"),
  yields: (block) => (block.op === "not" ? "truefalse" : "number"),
  entries: [{ name: "not", group: "conditions", preset: { op: "not" }, typed: "not" }],
});
