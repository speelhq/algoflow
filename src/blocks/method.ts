// Shared shape of the method block definitions (`blocks.md`, Methods): key `method:<name>`, the
// receiver in the `obj` slot, which binds as an atom, the arguments in one `args` slot, positional
// parameters with the argument counts of `expectedArgs`, and the name Python gives it, which the
// notation writes. A method used as a statement declares `statement`, its category, and its line,
// and its receiver declares the kind it takes, which is also its hint (`blocks.md`, Slots).
import type { Category } from "./categories";
import { createNodeId } from "@/lang/id";
import type { Expr, HeapId, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import { getHeapEntry } from "@/runtime/values";
import { createEmptyDraft } from "./draft";
import {
  defineExpr,
  expectedArgs,
  methodKey,
  type BlockDef,
  type Param,
  type RunContext,
} from "./types";

type Method = Extract<Expr, { type: "method" }>;

/** The list a method runs on: its heap entry's place and its items, which the method changes. */
export type Receiver = { ref: HeapId; items: Value[] };

export type MethodDef = {
  name: string;
  /** The kind of value it is a method of, which its receiver takes. */
  on: "list";
  params: Param[];
  /** The block menu's group, among whose statements the menu lists it. */
  category: Category;
  /** Its effect on the list, given the values of its arguments, and the value it gives. */
  apply(
    list: Receiver,
    args: Value[],
    block: Method,
    ctx: RunContext,
  ): Generator<Event, Value, void>;
};

/** A parameter's placeholder, as the notation and the line write it. */
const placeholder = (param: Param) => `{${param.name}}`;

export function defineMethod(def: MethodDef): BlockDef {
  const line = `{obj}.${def.name}(${def.params.map(placeholder).join(", ")})`;
  return defineExpr<"method">({
    key: methodKey(def.name),
    category: def.category,
    statement: true,
    slots: [
      { name: "obj", role: "expr", atom: true, hint: def.on, kind: def.on },
      { name: "args", role: "exprs" },
    ],
    params: def.params,
    callee: (block) => ({
      name: def.name,
      argc: block.type === "method" ? block.args.length : 0,
      family: "method",
    }),
    create: () => ({
      id: createNodeId(),
      type: "method",
      obj: createEmptyDraft(),
      name: def.name,
      args: def.params.filter((param) => !param.optional).map(() => createEmptyDraft()),
    }),
    *run(block, ctx) {
      // Python finds the method on the receiver before it evaluates the arguments, so a value that
      // has no such method fails first.
      const obj = yield* ctx.eval(block.obj);
      if (obj.t !== def.on) return ctx.valueError(block, obj);
      // Validation reports a wrong count before any run.
      const expected = expectedArgs(def.params, block.args.length);
      if (expected !== undefined)
        throw new Error(`${def.name} takes ${expected} arguments, given ${block.args.length}`);
      const args: Value[] = [];
      for (const arg of block.args) args.push(yield* ctx.eval(arg));
      const entry = getHeapEntry(ctx.heap, obj.ref);
      if (entry.type !== "list") throw new Error("list ref is not a list");
      return yield* def.apply({ ref: obj.ref, items: entry.items }, args, block, ctx);
    },
    python: (block, ctx) =>
      `${ctx.slot(block, "obj")}.${def.name}(${block.args.map((arg) => ctx.expr(arg)).join(", ")})`,
    notation: () => line,
    lines: [line],
  });
}
