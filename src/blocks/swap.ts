// The `swap` block definition: written `{a} ↔ {b}`, emitted `<a>, <b> = <b>, <a>`, and run in Python's
// order, each `write` carrying the place its value was read from, by which the driver shows an
// exchange as one step.
import { createNodeId } from "@/lang/id";
import { defineStmt } from "./types";
import { createEmptyDraft } from "./draft";

/** Its notation, which its one editor line writes too (`blocks.md`, Editor lines). */
const NOTATION = "{a} ↔ {b}";

export const swap = defineStmt<"swap">({
  key: "swap",
  category: "variables",
  slots: [
    // Each target stores the value that the other held (`blocks.md`, Slots).
    { name: "a", role: "target", hint: "first", stores: "b" },
    { name: "b", role: "target", hint: "second", stores: "a" },
  ],
  create: () => ({
    id: createNodeId(),
    type: "swap",
    a: createEmptyDraft(),
    b: createEmptyDraft(),
  }),
  *run(block, ctx) {
    // Python reads `b` then `a`, then finds `a` again and writes it, then `b`.
    const second = yield* ctx.read(block.b, block.id);
    const first = yield* ctx.read(block.a, block.id);
    for (const [target, read] of [
      [block.a, second],
      [block.b, first],
    ] as const) {
      const ref = yield* ctx.locate(target, block.id);
      ctx.save(ref, read.value);
      yield { type: "write", nodeId: block.id, ref, value: read.value, from: read.ref };
    }
    return undefined;
  },
  python: (block, ctx) => {
    const [a, b] = [ctx.expr(block.a), ctx.expr(block.b)];
    return [`${a}, ${b} = ${b}, ${a}`];
  },
  notation: () => NOTATION,
  lines: [{ label: "label", notation: NOTATION }],
});
