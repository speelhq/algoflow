// The method `append`: `nums.append(x)` adds `x` after the last item of a list, with its `insert`.
import { defineMethod, getArg } from "./method";

export const append = defineMethod({
  name: "append",
  on: "list",
  category: "list",
  params: [{ name: "x" }],
  statement: true,
  *evaluate(receiver, args, block) {
    const x = getArg(args, 0);
    receiver.items.push(x);
    const ref = { heap: receiver.ref, index: receiver.items.length - 1 };
    yield { type: "insert", nodeId: block.id, ref, value: x };
    return { t: "none" };
  },
});
