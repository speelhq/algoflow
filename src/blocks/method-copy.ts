// The method `copy`: `nums.copy()` gives a new list of the same items, one level deep, so the
// items that are lists themselves are shared (`language.md`, Semantics, Lists).
import { addToHeap } from "@/lang/data";
import { defineMethod } from "./method";

export const copy = defineMethod({
  name: "copy",
  on: "list",
  category: "list",
  params: [],
  yields: "list",
  entries: [{ name: "", group: "items", on: ["list"] }],
  // oxlint-disable-next-line require-yield -- a copy emits no event: the new list is no place yet
  *evaluate(receiver, _args, _block, ctx) {
    return { t: "list", ref: addToHeap(ctx.heap, { type: "list", items: [...receiver.items] }) };
  },
});
