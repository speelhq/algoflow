// Shared shape of the method blocks (`blocks.md`, Methods): key `method:<name>`, the receiver `obj`,
// which binds as an atom, one `args` slot, positional parameters, the argument counts of
// `expectedArgs`, and the name Python gives it, which the notation writes. A receiver of another
// kind than the method's `on` gives `E_VALUE` (`language.md`, Semantics, Lists).
import { createNodeId } from "@/lang/id";
import type { Expr, HeapId, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import { numberLiteral } from "@/python/number";
import {
  defineExpr,
  expectedArgs,
  methodKey,
  type BlockDef,
  type Param,
  type RunContext,
  type Slot,
} from "./types";
import type { Category } from "./categories";
import { createEmptyDraft } from "./draft";

type Method = Extract<Expr, { type: "method" }>;

export type MethodDef = {
  name: string;
  /** The kind of value the method is called on: a list or a dict, which the run holds on its heap. */
  on: "list" | "dict";
  params: Param[];
  /**
   * The block menu also lists it as a statement, in its `category`, which the block editor writes
   * in its line, its receiver a field that offers the variables of its kind (`blocks.md`, Methods;
   * Editor lines).
   */
  statement?: true;
  category?: Category;
  /** Its effect and value, given the receiver's heap entry and the arguments' values. */
  evaluate(
    receiver: HeapId,
    args: Value[],
    block: Method,
    ctx: RunContext,
  ): Generator<Event, Value, void>;
};

/** The line of a method that declares `statement`: its receiver and every parameter as fields. */
const methodLine = (def: MethodDef) =>
  `{obj}.${def.name}(${def.params.map((param) => `{${param.name}}`).join(", ")})`;

export function defineMethod(def: MethodDef): BlockDef {
  // A statement's receiver declares the kind that the method is on, and its hint is the same word
  // (`blocks.md`, Slots).
  const obj: Slot = def.statement
    ? { name: "obj", role: "expr", atom: true, kind: def.on, hint: def.on }
    : { name: "obj", role: "expr", atom: true };
  return defineExpr<"method">({
    key: methodKey(def.name),
    slots: [obj, { name: "args", role: "exprs" }],
    params: def.params,
    ...(def.statement ? { statement: true, lines: [methodLine(def)] } : {}),
    ...(def.category ? { category: def.category } : {}),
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
      // Validation reports a wrong count before any run, as it does for a builtin.
      const expected = expectedArgs(def.params, block.args.length);
      if (expected !== undefined)
        throw new Error(`${def.name} takes ${expected} arguments, given ${block.args.length}`);
      // Python finds the method on the receiver before it evaluates the arguments.
      const receiver = yield* ctx.eval(block.obj);
      if (receiver.t !== def.on || !("ref" in receiver)) return ctx.valueError(block, receiver);
      const args: Value[] = [];
      for (const arg of block.args) args.push(yield* ctx.eval(arg));
      return yield* def.evaluate(receiver.ref, args, block, ctx);
    },
    python: (block, ctx) => {
      // Python reads an `int` literal's digits and the `.` after them as a float, so that receiver
      // is written in parentheses (`emitter.md`, Parentheses).
      const written = ctx.slot(block, "obj");
      const receiver = numberLiteral(written)?.float === false ? `(${written})` : written;
      return `${receiver}.${def.name}(${block.args.map((arg) => ctx.expr(arg)).join(", ")})`;
    },
    notation: (block) => {
      // An optional parameter is written only when its argument is given.
      const given = def.params.filter((param, i) => !param.optional || i < block.args.length);
      return `{obj}.${def.name}(${given.map((param) => `{${param.name}}`).join(", ")})`;
    },
  });
}
