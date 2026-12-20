// The method `insert`: adds an item before the one at a position of a list, as Python's
// `list.insert` does, with its `insert` event (`language.md`, Semantics, Lists).
import { listIndexError } from "@/runtime/access";
import { getHeapEntry } from "@/runtime/values";
import { defineMethod } from "./method";

export const insert = defineMethod({
  name: "insert",
  on: "list",
  statement: true,
  category: "lists",
  params: [{ name: "position" }, { name: "value" }],
  *evaluate(list, [position = { t: "none" }, value = { t: "none" }], block, ctx) {
    // The position is a list index (`language.md`, Semantics, Lists).
    if (position.t !== "int") return listIndexError(position, block.id, ctx);
    const entry = getHeapEntry(ctx.heap, list);
    if (entry.type !== "list") throw new Error("list ref is not a list");
    const { length } = entry.items;
    // A negative position counts from the end, and one past either end adds at that end.
    const from = position.v < 0 ? length + position.v : position.v;
    const index = Math.min(Math.max(from, 0), length);
    entry.items.splice(index, 0, value);
    yield { type: "insert", nodeId: block.id, ref: { heap: list, index }, value };
    return { t: "none" };
  },
});
