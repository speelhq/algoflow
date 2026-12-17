// The method `insert`: `nums.insert(position, value)` adds an item before the item at a position,
// with its `insert`, as Python does: a negative position counts from the end, and a position past
// either end puts the item at that end.
import { typeName } from "@/runtime/values";
import { defineMethod } from "./method";

export const insert = defineMethod({
  name: "insert",
  on: "list",
  params: [{ name: "position" }, { name: "value" }],
  category: "lists",
  *apply(list, [position = { t: "none" }, value = { t: "none" }], block, ctx) {
    // A position is a list index, which is an int (`language.md`, Semantics, Values and the run).
    if (position.t !== "int")
      return ctx.fail(block.id, "E_TYPE", { left: "list", right: typeName(position) });
    const from = position.v < 0 ? list.items.length + position.v : position.v;
    const index = Math.min(Math.max(from, 0), list.items.length);
    list.items.splice(index, 0, value);
    yield { type: "insert", nodeId: block.id, ref: { heap: list.ref, index }, value };
    return { t: "none" };
  },
});
