// The method `insert`: `nums.insert(i, x)` puts `x` before position `i`, a negative `i` counted
// from the end and one past either end taken as that end, as Python does, with its `insert`.
import { toPositionInt } from "@/runtime/access";
import { defineMethod, getArg } from "./method";

export const insert = defineMethod({
  name: "insert",
  on: "list",
  category: "list",
  params: [{ name: "i" }, { name: "x" }],
  statement: true,
  *evaluate(receiver, args, block, ctx) {
    const [i, x] = [getArg(args, 0), getArg(args, 1)];
    const { length } = receiver.items;
    const given = toPositionInt(i, block.id, ctx);
    const index = Math.min(Math.max(given < 0 ? length + given : given, 0), length);
    receiver.items.splice(index, 0, x);
    yield { type: "insert", nodeId: block.id, ref: { heap: receiver.ref, index }, value: x };
    return { t: "none" };
  },
});
