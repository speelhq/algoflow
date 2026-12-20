// The method `append`: adds an item after the last one of a list, with its `insert` event
// (`language.md`, Semantics, Lists).
import { getHeapEntry } from "@/runtime/values";
import { defineMethod } from "./method";

export const append = defineMethod({
  name: "append",
  on: "list",
  statement: true,
  category: "lists",
  params: [{ name: "value" }],
  *evaluate(list, [value = { t: "none" }], block, ctx) {
    const entry = getHeapEntry(ctx.heap, list);
    if (entry.type !== "list") throw new Error("list ref is not a list");
    entry.items.push(value);
    yield {
      type: "insert",
      nodeId: block.id,
      ref: { heap: list, index: entry.items.length - 1 },
      value,
    };
    return { t: "none" };
  },
});
