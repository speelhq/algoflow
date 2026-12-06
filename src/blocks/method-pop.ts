// The method `pop`: `nums.pop()` takes the last item of a list, and `nums.pop(i)` the item at
// position `i`, as its value, with the `remove` of the place it leaves; an empty list fails with
// `E_POP_EMPTY`, whatever the position.
import { listIndex } from "@/runtime/access";
import { defineMethod, getArg } from "./method";

export const pop = defineMethod({
  name: "pop",
  on: "list",
  category: "list",
  params: [{ name: "i", optional: true }],
  entries: [{ name: "", group: "items", on: ["list"] }],
  *evaluate(receiver, args, block, ctx) {
    const { items } = receiver;
    if (items.length === 0) return ctx.fail(block.id, "E_POP_EMPTY");
    const index =
      args.length === 0 ? items.length - 1 : listIndex(items, getArg(args, 0), block.id, ctx);
    const [value] = items.splice(index, 1);
    if (!value) throw new Error(`no item at ${index}`);
    yield { type: "remove", nodeId: block.id, ref: { heap: receiver.ref, index }, value };
    return value;
  },
});
