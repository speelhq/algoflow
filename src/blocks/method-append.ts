// The method `append`: `nums.append(value)` adds an item at the end of a list, with its `insert`.
import { defineMethod } from "./method";

export const append = defineMethod({
  name: "append",
  on: "list",
  params: [{ name: "value" }],
  category: "lists",
  *apply(list, [value = { t: "none" }], block) {
    list.items.push(value);
    yield {
      type: "insert",
      nodeId: block.id,
      ref: { heap: list.ref, index: list.items.length - 1 },
      value,
    };
    return { t: "none" };
  },
});
